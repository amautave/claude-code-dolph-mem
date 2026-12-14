'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const failures = require('../scripts/lib/failures');
const { project, read, exists } = require('./helpers');

const HOOK = path.join(__dirname, '..', 'scripts', 'hook.js');

// Stands in for `claude`: records its call, then answers, fails or hangs.
const FAKE = `#!/usr/bin/env node
const fs = require('fs');
const input = fs.readFileSync(0, 'utf8');
fs.appendFileSync(__dirname + '/calls', JSON.stringify({ args: process.argv.slice(2), input, child: process.env.DOLPH_CHILD }) + '\\n');
if (process.env.FAKE === 'hang') setTimeout(() => {}, 60000);
else if (process.env.FAKE === 'error') process.exit(1);
else process.stdout.write(process.env.FAKE || '[]');
`;

const RULE = '---\ndolph:\n  id: db-migration\n  match: "prompt: migrat"\n---\nSchema changes need a migration file.\n';

function setup(t, files = {}) {
  const root = project(t, { '.claude/dolph/rules/db-migration.md': RULE, 'bin/claude': FAKE, ...files });
  fs.chmodSync(path.join(root, 'bin/claude'), 0o755);
  return root;
}

const calls = (root) =>
  exists(root, 'bin/calls') ? read(root, 'bin/calls').trim().split('\n').map((line) => JSON.parse(line)) : [];

// `model` is what the fake does; undefined leaves model assist off.
function hook(root, event, input, model, extra = {}) {
  const env = { ...process.env, PATH: `${path.join(root, 'bin')}${path.delimiter}${process.env.PATH}`, ...extra };
  delete env.CLAUDE_PROJECT_DIR;
  delete env.DOLPH_MODEL;
  if (model !== undefined) Object.assign(env, { DOLPH_MODEL: '1', FAKE: model });
  const out = spawnSync(process.execPath, [HOOK, event], {
    input: JSON.stringify({ cwd: root, session_id: 's1', ...input }),
    encoding: 'utf8',
    env,
  });
  assert.strictEqual(out.status, 0);
  return out.stdout;
}

const ask = (root, prompt, model, extra) => hook(root, 'UserPromptSubmit', { prompt }, model, extra);

test('off by default: no model process', (t) => {
  const root = setup(t);
  assert.strictEqual(ask(root, 'add a column to the tasks table'), '');
  assert.strictEqual(calls(root).length, 0);
});

test('the model adds a rule no pattern matched', (t) => {
  const root = setup(t);
  assert.match(ask(root, 'add a column to the tasks table', '```json\n["db-migration","made-up"]\n```'), /db-migration — Schema/);
  const [call] = calls(root);
  assert.strictEqual(call.child, '1');
  assert.strictEqual(call.args[call.args.indexOf('--tools') + 1], '');
  assert.match(call.input, /add a column to the tasks table/);
});

test('a pattern match is left alone, without a call', (t) => {
  const root = setup(t);
  assert.match(ask(root, 'write the migration', '[]'), /db-migration/);
  assert.strictEqual(calls(root).length, 0);
});

test('a failed call or an unreadable answer adds nothing', (t) => {
  for (const model of ['error', 'yes, db-migration', '["made-up"]']) {
    assert.strictEqual(ask(setup(t), 'add a column', model), '', model);
  }
});

test('the text sent is redacted', (t) => {
  const root = setup(t, { '.env': 'DB_PASS=hunter2secret\n' });
  ask(root, 'log in with hunter2secret', '[]');
  const [{ input }] = calls(root);
  assert.match(input, /log in with \[redacted\]/);
  assert.ok(!input.includes('hunter2secret'));
});

test('inside the model call the hooks do nothing', (t) => {
  const root = setup(t);
  assert.strictEqual(ask(root, 'write the migration', '[]', { DOLPH_CHILD: '1' }), '');
  assert.ok(!exists(root, '.dolph'));
});

function failed(t, ...pairs) {
  const root = setup(t);
  for (const [bad, good] of pairs) {
    failures.log(root, 's1', bad, 'Exit code 1');
    failures.succeed(root, 's1', good);
  }
  return root;
}
const stop = (root, model) => hook(root, 'Stop', {}, model);
const offered = (root) => JSON.parse(read(root, '.dolph/state.json')).failures.map((e) => e.offered);

test('a rejected typo pair does not block and is not asked again', (t) => {
  const root = failed(t, ['npm tset unit', 'npm test unit']);
  assert.strictEqual(stop(root, '[]'), '');
  assert.deepStrictEqual(offered(root), [true]);
  assert.strictEqual(stop(root, '[]'), '');
  assert.strictEqual(calls(root).length, 1);
});

test('only the pairs the model keeps are offered', (t) => {
  const root = failed(t, ['npm tset unit', 'npm test unit'], ['yarn build', 'pnpm build']);
  const { reason } = JSON.parse(stop(root, '[2]'));
  assert.match(reason, /pnpm build/);
  assert.doesNotMatch(reason, /tset/);
});

test('a model that fails or hangs keeps every pair', (t) => {
  for (const model of ['error', 'hang']) {
    const root = failed(t, ['npm tset unit', 'npm test unit']);
    assert.match(JSON.parse(stop(root, model)).reason, /tset/, model);
  }
});
