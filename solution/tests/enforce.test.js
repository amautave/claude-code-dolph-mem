'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const rules = require('../scripts/lib/rules');
const enforce = require('../scripts/lib/enforce');
const { project, read } = require('./helpers');

const NPM = { text: 'Use pnpm.', why: 'lockfile', paths: ['web/**'], forbid: 'bash: \\bnpm test\\b' };
const GEN = { text: 'Do not edit src/gen.', forbid: 'edit: src/gen/**' };
const only = (root) => rules.list(root)[0];
const breaks = (root) => JSON.parse(read(root, '.dolph/state.json')).breaks;

test('forbid matches the breaking action only', (t) => {
  const root = project(t);
  rules.save(root, NPM);
  rules.save(root, GEN);
  const ids = (tool, args) => enforce.forCall(rules.list(root), root, tool, args).map((r) => r.id);
  const gen = { file_path: path.join(root, 'src/gen/api.ts') };
  assert.deepStrictEqual(ids('Bash', { command: 'cd web && npm test' }), ['use-pnpm']);
  assert.deepStrictEqual(ids('Bash', { command: 'pnpm test' }), []);
  assert.deepStrictEqual(ids('Write', gen), ['do-not-edit-src-gen']);
  assert.deepStrictEqual(ids('NotebookEdit', { notebook_path: 'src/gen/n.ipynb' }), ['do-not-edit-src-gen']);
  assert.deepStrictEqual(ids('Read', gen), []);
  assert.deepStrictEqual(ids('Edit', { file_path: '/elsewhere/src/gen/api.ts' }), []);
});

test('the second break blocks the rule in its file, reset forgets the count', (t) => {
  const root = project(t);
  rules.save(root, NPM);
  const before = only(root);
  assert.deepStrictEqual(enforce.count(root, before), { count: 1, blocked: false });
  assert.strictEqual(only(root).enforce, 'remind');
  assert.deepStrictEqual(enforce.count(root, before), { count: 2, blocked: true });
  assert.deepStrictEqual(only(root), { ...before, enforce: 'block' });
  assert.deepStrictEqual(Object.keys(breaks(root)['use-pnpm']), ['count', 'at']);
  enforce.reset(root, 'use-pnpm');
  assert.deepStrictEqual(breaks(root), {});
});

test('a refused rule write keeps the count and does not block', (t) => {
  const root = project(t);
  rules.save(root, NPM);
  const rule = only(root);
  enforce.count(root, rule);
  const dir = path.join(root, rule.dir);
  fs.chmodSync(dir, 0o500);
  const out = enforce.count(root, rule);
  fs.chmodSync(dir, 0o700);
  assert.deepStrictEqual(out, { count: 2, blocked: false });
  assert.strictEqual(breaks(root)['use-pnpm'].count, 2);
});
