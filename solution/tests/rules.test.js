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
  forbid: 'bash: \\bgit push\\b',
  enforce: 'block',
};

test('every field round trips', (t) => {
  const root = project(t);
  const id = rules.save(root, full);
  assert.deepStrictEqual(rules.list(root), [{ ...full, id, dir: '.claude/rules/dolph' }]);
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

const moment = { text: 'Run npm test first.', match: 'bash: git push' };

test('a match rule goes to the plugin folder; list and remove span both', (t) => {
  const root = project(t);
  rules.save(root, { text: 'one' });
  const id = rules.save(root, moment);
  assert.ok(exists(root, `.claude/dolph/rules/${id}.md`));
  assert.ok(!exists(root, `.claude/rules/dolph/${id}.md`));
  assert.deepStrictEqual(rules.list(root).map((r) => r.dir), ['.claude/rules/dolph', '.claude/dolph/rules']);
  rules.remove(root, id);
  assert.deepStrictEqual(rules.list(root).map((r) => r.id), ['one']);
});

test('an id is unique across folders, and an update moves the rule', (t) => {
  const root = project(t);
  const id = rules.save(root, { text: 'Use pnpm.' });
  assert.strictEqual(rules.save(root, { text: 'Use pnpm!', match: 'prompt: install' }), 'use-pnpm-2');
  rules.save(root, { id, text: 'Use pnpm.', match: 'bash: npm' });
  assert.ok(exists(root, '.claude/dolph/rules/use-pnpm.md'));
  assert.ok(!exists(root, '.claude/rules/dolph/use-pnpm.md'));
});

test('a bad match or two scopes is refused and writes nothing', (t) => {
  const root = project(t);
  for (const bad of [{ match: 'bash: git (push' }, { match: 'tool: Edit' }, { match: '' }]) {
    assert.throws(() => rules.save(root, { text: 'x', ...bad }), /match is/);
  }
  assert.throws(() => rules.save(root, { text: 'x', paths: ['db/**'], match: 'prompt: migration' }), /not both/);
  assert.ok(!exists(root, '.claude'));
});

test('a bad checkable until is refused; free text is saved', (t) => {
  const root = project(t);
  for (const until of ['date: next week', 'date: 2026-02-30', 'gone: ', 'merged:', 'exists:  ']) {
    assert.throws(() => rules.save(root, { text: 'x', until }), /until is "date:/, until);
  }
  assert.ok(!exists(root, '.claude'));
  rules.save(root, { text: 'x', until: 'the redesign ships' });
  assert.strictEqual(rules.list(root)[0].until, 'the redesign ships');
});

test('a retired id is not reused, and retired files are not listed', (t) => {
  const old = '---\ndolph:\n  id: x\n---\nold\n';
  const root = project(t, { '.claude/dolph/retired/x.md': old });
  assert.strictEqual(rules.save(root, { text: 'x' }), 'x-2');
  assert.strictEqual(read(root, '.claude/dolph/retired/x.md'), old);
  assert.deepStrictEqual(rules.list(root).map((r) => r.id), ['x-2']);
});

test('rule text is capped at 400 characters', (t) => {
  const root = project(t);
  assert.throws(() => rules.save(root, { text: 'x'.repeat(401) }), /400 characters/);
  assert.deepStrictEqual(rules.list(root), []);
  rules.save(root, { text: 'x'.repeat(400) });
  assert.strictEqual(rules.list(root).length, 1);
});

test('forbid round trips, does not pick the folder, and is redacted', (t) => {
  const root = project(t);
  const full = { text: 'Use pnpm.', why: 'lock', said_by: 'Ana', said_at: '2026-12-01', until: 'later', forbid: 'bash: \\bnpm test\\b', enforce: 'block' };
  const wide = rules.save(root, { ...full, paths: ['web/**'] });
  assert.deepStrictEqual(rules.list(root), [{ ...full, paths: ['web/**'], id: wide, dir: '.claude/rules/dolph' }]);
  const moment = rules.save(root, { text: 'Ask first.', match: 'bash: deploy', forbid: 'edit: src/gen/**' });
  assert.ok(exists(root, `.claude/dolph/rules/${moment}.md`));
  const id = rules.save(root, { text: 'No tokens.', forbid: `bash: curl ${fake.github}` });
  const stored = read(root, `.claude/rules/dolph/${id}.md`);
  assert.ok(stored.includes('[redacted]') && !stored.includes(fake.github));
});

test('a bad forbid, or block without one, saves nothing', (t) => {
  const root = project(t);
  for (const forbid of ['bash: npm (test', 'prompt: npm', 'edit: ', '']) {
    assert.throws(() => rules.save(root, { text: 'x', forbid }), /forbid is "bash: <regex>" or "edit: <glob>"/, forbid);
  }
  assert.throws(() => rules.save(root, { text: 'x', enforce: 'block' }), /block needs a forbid/);
  assert.deepStrictEqual(rules.list(root), []);
});
