'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { execFileSync } = require('child_process');
const state = require('../scripts/lib/state');
const { project, read, fake } = require('./helpers');

test('missing or corrupt state reads as empty', (t) => {
  assert.deepStrictEqual(state.read(project(t)), {});
  for (const bad of ['{nope', '[1]', 'null']) {
    assert.deepStrictEqual(state.read(project(t, { '.dolph/state.json': bad })), {});
  }
});

test('state round trips and stays out of git', (t) => {
  const root = project(t);
  execFileSync('git', ['init', '-q'], { cwd: root });
  const data = { breaks: { 'rotate-api-key': 2 }, failures: [] };
  state.write(root, data);
  assert.deepStrictEqual(state.read(root), data);
  assert.strictEqual(read(root, '.dolph/.gitignore'), '*\n');
  assert.strictEqual(execFileSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' }), '');
});

test('secrets in logged commands are masked and the JSON stays valid', (t) => {
  const root = project(t);
  state.write(root, { failures: [`curl -H "Authorization: ${fake.bearer}" x`, `TOKEN="abc123xyz" npm test`] });
  const raw = read(root, '.dolph/state.json');
  assert.ok(!raw.includes('abc123xyz') && !raw.includes('abcdef123456'));
  assert.strictEqual(state.read(root).failures.length, 2);
});
