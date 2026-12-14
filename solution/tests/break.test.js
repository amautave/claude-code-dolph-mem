'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { spawnSync } = require('child_process');
const rules = require('../scripts/lib/rules');
const { project, read, exists } = require('./helpers');

const SCRIPT = path.join(__dirname, '..', 'scripts', 'break.js');
const report = (root, id) =>
  spawnSync(process.execPath, [SCRIPT], { input: `id: ${id}\n`, encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: root } });

test('the second reported break blocks a rule with a forbid', (t) => {
  const root = project(t);
  rules.save(root, { text: 'Use pnpm.', forbid: 'bash: \\bnpm\\b' });
  assert.match(report(root, 'use-pnpm').stdout, /broken 1 of 2/);
  assert.match(report(root, 'use-pnpm').stdout, /now blocked: bash: \\bnpm\\b/);
  assert.strictEqual(rules.list(root)[0].enforce, 'block');
  const before = read(root, '.dolph/state.json');
  assert.match(report(root, 'use-pnpm').stdout, /already blocked/);
  assert.strictEqual(read(root, '.dolph/state.json'), before);
});

test('a rule without forbid asks for one', (t) => {
  const root = project(t);
  rules.save(root, { text: 'Small commits.' });
  report(root, 'small-commits');
  assert.match(report(root, 'small-commits').stdout, /has no forbid.*Ask the user/);
  assert.strictEqual(rules.list(root)[0].enforce, 'remind');
});

test('an unknown id fails and writes nothing', (t) => {
  const root = project(t);
  const { status, stderr } = report(root, 'nope');
  assert.strictEqual(status, 1);
  assert.match(stderr, /no rule with id "nope"/);
  assert.ok(!exists(root, '.dolph'));
});
