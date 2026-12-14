'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { looksLikeDecision, indexText } = require('../scripts/lib/capture');

test('spots decisions', () => {
  for (const prompt of [
    'From now on, use pnpm',
    'never edit files under src/legacy',
    'We decided to drop Node 16',
    'remember that staging deploys on Fridays',
    'use pnpm instead of npm',
  ]) assert.ok(looksLikeDecision(prompt), prompt);
});

test('ignores ordinary prompts, slash commands and a missing prompt', () => {
  for (const prompt of ['fix the failing test in cart.spec.ts', '/dolph-mem:remember always use pnpm', '', undefined]) {
    assert.ok(!looksLikeDecision(prompt), String(prompt));
  }
});

const rule = (id, paths, text = 'Some rule.') => ({ id, paths, text });

test('index counts project-wide rules and lists scoped ones', () => {
  const text = indexText([rule('a'), rule('b'), rule('legacy', ['src/legacy/**'], 'x'.repeat(100))]);
  assert.match(text, /2 project-wide rules are loaded/);
  assert.ok(text.includes(`- legacy [src/legacy/**]: ${'x'.repeat(80)}…\n`));
  assert.ok(!text.includes('- a'));
});

test('no rules, no index', () => assert.strictEqual(indexText([]), ''));

test('index stays short', () => {
  const text = indexText(Array.from({ length: 23 }, (_, i) => rule(`r${i}`, ['web/**'])));
  assert.strictEqual(text.match(/^- /gm).length, 20);
  assert.match(text, /and 3 more/);
});

test('index lists task and moment rules', () => {
  const text = indexText([rule('a'), { id: 'push', match: 'bash: git push', text: 'Test first.' }]);
  assert.match(text, /1 project-wide rule is loaded/);
  assert.match(text, /- push \[bash: git push\]: Test first\./);
});
