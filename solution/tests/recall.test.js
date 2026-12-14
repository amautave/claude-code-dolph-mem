'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const recall = require('../scripts/lib/recall');
const state = require('../scripts/lib/state');
const { project } = require('./helpers');

const rule = (id, extra) => ({ id, text: `${id} text`, dir: '.claude/rules/dolph', ...extra });

test('globs', () => {
  const hit = (glob, file) => recall.globRegExp(glob).test(file);
  assert.ok(hit('src/legacy/**', 'src/legacy/a/b.js'));
  assert.ok(!hit('src/legacy/**', 'src/legacy-new/b.js'));
  assert.ok(hit('**/*.ts', 'a.ts') && hit('**/*.ts', 'x/y/a.ts'));
  assert.ok(!hit('*.ts', 'x/a.ts'));
  assert.ok(hit('src/*.{ts,tsx}', 'src/a.tsx') && !hit('src/*.{ts,tsx}', 'src/a.js'));
  assert.ok(hit('{web,api}/**/*.js', 'api/x.js'));
  assert.ok(!hit('a.js', 'abjs'));
});

test('files are matched inside the project only', (t) => {
  const root = project(t);
  const all = [rule('a', { paths: ['**/*.js'] })];
  assert.strictEqual(recall.forFile(all, root, path.join(root, 'src/x.js')).length, 1);
  assert.strictEqual(recall.forFile(all, root, path.join(root, '..', 'x.js')).length, 0);
  assert.strictEqual(recall.forFile(all, root, undefined).length, 0);
});

test('prompt and bash rules match their own kind, ignoring case; broken ones are skipped', () => {
  const all = [rule('p', { match: 'prompt: migration' }), rule('b', { match: 'bash: git push' }), rule('x', { match: 'bash: (' })];
  assert.deepStrictEqual(recall.forText(all, 'prompt', 'Add a MIGRATION').map((r) => r.id), ['p']);
  assert.deepStrictEqual(recall.forText(all, 'bash', 'GIT PUSH origin').map((r) => r.id), ['b']);
  assert.deepStrictEqual(recall.forText(all, 'bash', 'ls'), []);
});

test('a shown rule is filtered until its text changes; state holds only ids and hashes', (t) => {
  const root = project(t);
  const a = rule('a');
  assert.ok(recall.add(root, 's1', [a]));
  assert.deepStrictEqual(recall.unseen(root, 's1', [a]), []);
  assert.strictEqual(recall.unseen(root, 's2', [a]).length, 1);
  assert.strictEqual(recall.unseen(root, 's1', [{ ...a, text: 'new' }]).length, 1);
  assert.match(state.read(root).seen.s1[0], /^a#[0-9a-f]{8}$/);
});

test('only the 20 most recently written sessions are kept', (t) => {
  const root = project(t);
  for (let i = 1; i <= 20; i++) recall.add(root, `s${i}`, [rule('a')]);
  recall.add(root, 's1', [rule('b')]);
  recall.add(root, 's21', [rule('a')]);
  const kept = Object.keys(state.read(root).seen);
  assert.strictEqual(kept.length, 20);
  assert.ok(kept.includes('s1') && !kept.includes('s2'));
});

test('at most 5 rules in full, the rest by id and folder', () => {
  const out = recall.format('head:', ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((id) => rule(id, { why: 'w' })));
  assert.match(out, /- e — e text \(why: w\)/);
  assert.doesNotMatch(out, /f text/);
  assert.match(out, /also: f, g \(in \.claude\/rules\/dolph\/\)/);
});

test('subagent entries do not count against the 20 sessions, and go with their session', (t) => {
  const root = project(t);
  recall.add(root, 'old', [rule('a')]);
  recall.add(root, 'old/agent', [rule('a')]);
  for (let i = 1; i <= 19; i++) recall.add(root, `s${i}`, [rule('a')]);
  recall.add(root, 's1/agent', [rule('a')]);
  assert.strictEqual(Object.keys(state.read(root).seen).length, 22);
  recall.add(root, 's20', [rule('a')]);
  assert.deepStrictEqual(Object.keys(state.read(root).seen).filter((k) => k.startsWith('old')), []);
});
