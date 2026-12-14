'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');
const rules = require('../scripts/lib/rules');
const { project, read, fake } = require('./helpers');

const SCRIPT = path.join(__dirname, '..', 'scripts', 'remember.js');
const lines = (fields) =>
  Object.entries(fields)
    .flatMap(([key, value]) => [value].flat().map((v) => `${key}: ${v}\n`))
    .join('');
const save = (root, input) =>
  spawnSync(process.execPath, [SCRIPT], {
    input: typeof input === 'string' ? input : lines(input),
    encoding: 'utf8',
    env: { ...process.env, CLAUDE_PROJECT_DIR: root },
  });

test('saves every field and prints id and path', (t) => {
  const root = project(t);
  const input = { text: 'Use pnpm, not npm', why: 'the {"lock"} is pnpm: keep it', said_by: 'Ana', said_at: '2026-12-01', paths: ['web/**', 'api/*.{js,ts}'] };
  const { status, stdout } = save(root, input);
  assert.deepStrictEqual([status, stdout], [0, 'saved use-pnpm-not-npm .claude/rules/dolph/use-pnpm-not-npm.md\n']);
  assert.deepStrictEqual(rules.list(root), [{ ...input, id: 'use-pnpm-not-npm', enforce: 'remind', dir: '.claude/rules/dolph' }]);
});

test('fills said_by from git and said_at with today', (t) => {
  const root = project(t);
  execFileSync('git', ['init', '-q', root]);
  execFileSync('git', ['-C', root, 'config', 'user.name', 'Ana']);
  const before = new Date().toISOString().slice(0, 10);
  assert.strictEqual(save(root, { text: 'a', why: 'b' }).status, 0);
  const [rule] = rules.list(root);
  assert.strictEqual(rule.said_by, 'Ana');
  assert.ok([before, new Date().toISOString().slice(0, 10)].includes(rule.said_at));
});

test('said_by is "user" outside a git repo', (t) => {
  const root = project(t);
  save(root, { text: 'a', why: 'b' });
  assert.strictEqual(rules.list(root)[0].said_by, 'user');
});

test('bad input writes nothing', (t) => {
  const root = project(t);
  for (const [input, reason] of [
    [{ text: 'a' }, /why is required/],
    [{ why: 'b' }, /text is required/],
    [{ text: 'a', why: 'b', paths: '' }, /paths needs a glob/],
    ['{"text": "a"}', /line 1 is not/],
    ['text: a\ntext: b\nwhy: c\n', /text is given twice/],
    ['', /text is required/],
  ]) {
    const { status, stderr } = save(root, input);
    assert.strictEqual(status, 1);
    assert.match(stderr, reason);
  }
  assert.deepStrictEqual(fs.readdirSync(root), []);
});

test('an existing id replaces that rule', (t) => {
  const root = project(t);
  save(root, { text: 'Use pnpm', why: 'old' });
  assert.strictEqual(save(root, { id: 'use-pnpm', text: 'Use pnpm', why: 'new' }).status, 0);
  assert.deepStrictEqual(rules.list(root).map((r) => r.why), ['new']);
});

test('secrets reach neither the file nor its name', (t) => {
  const root = project(t, { '.env': 'DB_PASS=correcthorse\n' });
  assert.strictEqual(save(root, { text: `${fake.github} is the token`, why: 'db password is correcthorse' }).status, 0);
  const [name] = fs.readdirSync(path.join(root, '.claude/rules/dolph'));
  const content = read(root, `.claude/rules/dolph/${name}`);
  assert.match(content, /\[redacted\]/);
  for (const secret of [fake.github, 'correcthorse']) assert.ok(!content.includes(secret));
  assert.ok(!name.includes('a1b2'));
});

test('a match rule lands in the plugin folder; paths with match writes nothing', (t) => {
  const root = project(t);
  const input = { text: 'Make migrations reversible', why: 'rollbacks', match: 'prompt: migration' };
  assert.strictEqual(save(root, input).stdout, 'saved make-migrations-reversible .claude/dolph/rules/make-migrations-reversible.md\n');
  const both = save(root, { text: 'x', why: 'y', match: 'bash: ls', paths: 'db/**' });
  assert.strictEqual(both.status, 1);
  assert.match(both.stderr, /not both/);
  assert.strictEqual(rules.list(root).length, 1);
});

test('a bad until date writes nothing and names the formats', (t) => {
  const root = project(t);
  const { status, stderr } = save(root, { text: 'a', why: 'b', until: 'date: 2026-13-45' });
  assert.strictEqual(status, 1);
  assert.match(stderr, /date: YYYY-MM-DD.*merged: <branch>.*gone: <glob>.*exists: <glob>/);
  assert.deepStrictEqual(fs.readdirSync(root), []);
});
