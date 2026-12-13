'use strict';
const test = require('node:test');
const assert = require('node:assert');
const rules = require('../scripts/lib/rules');
const { project, read, exists, fake } = require('./helpers');

const full = {
  text: 'Do not edit files under src/legacy/checkout until the redesign is merged.',
  paths: ['src/legacy/**'],
  said_by: 'user',
  said_at: '2026-12-13',
  why: 'Redesign: "checkout" is on branch redesign-checkout # soon',
  until: 'branch redesign-checkout merged',
  match: 'src/legacy/checkout/**',
  enforce: 'block',
};

test('every field round trips', (t) => {
  const root = project(t);
  const id = rules.save(root, full);
  assert.deepStrictEqual(rules.list(root), [{ ...full, id }]);
});

test('a project-wide rule has no paths key and defaults to remind', (t) => {
  const root = project(t);
  const id = rules.save(root, { text: 'Use pnpm.' });
  assert.strictEqual(id, 'use-pnpm');
  assert.ok(!read(root, `.claude/rules/dolph/${id}.md`).includes('paths:'));
  assert.strictEqual(rules.list(root)[0].enforce, 'remind');
});

test('an id clash gets a new id; saving by id replaces', (t) => {
  const root = project(t);
  const first = rules.save(root, { text: 'Use pnpm.' });
  const second = rules.save(root, { text: 'Use pnpm!' });
  assert.deepStrictEqual([first, second], ['use-pnpm', 'use-pnpm-2']);
  rules.save(root, { id: first, text: 'Use bun.' });
  assert.deepStrictEqual(rules.list(root).map((r) => r.text).sort(), ['Use bun.', 'Use pnpm!']);
});

test('remove by id leaves the others', (t) => {
  const root = project(t);
  rules.save(root, { text: 'one' });
  rules.save(root, { text: 'two' });
  rules.remove(root, 'one');
  assert.ok(!exists(root, '.claude/rules/dolph/one.md'));
  assert.deepStrictEqual(rules.list(root).map((r) => r.id), ['two']);
  assert.throws(() => rules.remove(root, '../../x'), /bad rule id/);
});

test('a broken file is skipped', (t) => {
  const root = project(t, {
    '.claude/rules/dolph/no-front.md': 'just text',
    '.claude/rules/dolph/bad-quote.md': '---\ndolph:\n  id: x\n  why: "open\n---\nbody\n',
  });
  rules.save(root, { text: 'good' });
  assert.deepStrictEqual(rules.list(root).map((r) => r.id), ['good']);
});

test('no secret reaches the file or its name', (t) => {
  const root = project(t, { '.env': 'PASS=correcthorse\nODD=pa"ss\\word99\n' });
  const id = rules.save(root, {
    text: `correcthorse ${fake.github}`,
    why: `run with API_KEY="abc123xyz" and pa"ss\\word99`,
    said_by: fake.openai,
    paths: ['src/correcthorse/**'],
  });
  const file = read(root, `.claude/rules/dolph/${id}.md`);
  for (const secret of ['correcthorse', 'abc123xyz', 'word99', fake.github, fake.openai]) {
    assert.ok(!file.includes(secret), secret);
  }
  assert.ok(!id.includes('correcthorse'));
});
