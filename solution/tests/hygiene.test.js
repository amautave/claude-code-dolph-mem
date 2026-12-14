'use strict';
const test = require('node:test');
const assert = require('node:assert');
const hygiene = require('../scripts/lib/hygiene');

const rule = (id, text, extra = {}) => ({ id, text, ...extra });
const ids = (found) => found.map((r) => r.id);
const pnpm = rule('pnpm', 'Use pnpm, not npm.');

test('duplicates and contradictions are related', () => {
  for (const text of ['Always use pnpm instead of npm.', 'Use npm, not pnpm.']) {
    assert.deepStrictEqual(ids(hygiene.related([pnpm], text)), ['pnpm'], text);
  }
});

test('one shared topic word is enough, common words are not', () => {
  const auth = rule('auth', 'Send the auth token in the Authorization header for src/api calls.');
  assert.deepStrictEqual(ids(hygiene.related([auth], 'Return errors from src/api as JSON problem details.')), ['auth']);
  assert.deepStrictEqual(hygiene.related([pnpm], 'Write commit messages in English.'), []);
  assert.deepStrictEqual(hygiene.related([rule('a', 'use not never always')], 'Always use, never not.'), []);
});

test('ignored ids are left out and more shared words rank first', () => {
  const all = [rule('a', 'alpha'), rule('b', 'alpha beta'), rule('c', 'alpha beta')];
  assert.deepStrictEqual(ids(hygiene.related(all, 'alpha betas')), ['b', 'c', 'a']);
  assert.deepStrictEqual(ids(hygiene.related(all, 'alpha', ['a', 'b'])), ['c']);
  assert.deepStrictEqual(hygiene.pairs(all).map((p) => p.a.id + p.b.id), ['bc', 'ab', 'ac']);
});

test('size note counts project-wide rules only', () => {
  const wide = (n) => Array.from({ length: n }, (_, i) => rule(`w${i}`, 'short'));
  assert.match(hygiene.sizeNote(wide(21)), /21 project-wide rules.*limits 20 .*\/dolph-mem:tidy/);
  assert.strictEqual(hygiene.sizeNote(wide(20)), '');
  assert.match(hygiene.sizeNote([rule('big', 'x'.repeat(4001))]), /4001 characters/);
  const folder = Array.from({ length: 30 }, (_, i) => rule(`f${i}`, 'short', { paths: ['src/**'] }));
  assert.strictEqual(hygiene.sizeNote([...folder, ...wide(2)]), '');
});
