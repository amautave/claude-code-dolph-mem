'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');
const rules = require('../scripts/lib/rules');
const enforcement = require('../scripts/lib/enforce');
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

const active = (root) => rules.list(root).map((r) => r.id).sort();
const PNPM = { id: 'use-pnpm-not-npm', text: 'Use pnpm, not npm.' };

test('a related rule refuses the save once, without echoing the new text', (t) => {
  for (const [old, text] of [
    [PNPM, 'Always use pnpm instead of npm.'],
    [PNPM, 'Use npm, not pnpm.'],
    [{ id: 'api-auth-header', text: 'Send the auth token in the Authorization header for src/api calls.' }, 'Return errors from src/api as JSON problem details.'],
  ]) {
    const root = project(t);
    rules.save(root, old);
    const { status, stderr, stdout } = save(root, { text, why: 'b' });
    assert.deepStrictEqual([status, stdout], [1, '']);
    assert.ok(stderr.includes(`- ${old.id}: ${old.text}`), stderr);
    assert.match(stderr, /Judge each one[\s\S]*id: <id>[\s\S]*replaces: <id>[\s\S]*distinct: yes/);
    assert.ok(!stderr.includes(text));
    assert.deepStrictEqual(active(root), [old.id]);
  }
});

test('an unrelated rule is saved', (t) => {
  const root = project(t);
  rules.save(root, PNPM);
  assert.strictEqual(save(root, { text: 'Write commit messages in English.', why: 'b' }).status, 0);
});

test('many related rules list 5 and count the rest', (t) => {
  const root = project(t);
  for (let n = 1; n <= 8; n++) rules.save(root, { id: `r${n}`, text: `deploy ${n}` });
  const { stderr } = save(root, { text: 'deploy on Friday', why: 'b' });
  assert.strictEqual(stderr.match(/^- r\d/gm).length, 5);
  assert.match(stderr, /and 3 more related rules/);
});

test('an update is checked against the other rules only', (t) => {
  const root = project(t);
  rules.save(root, PNPM);
  assert.strictEqual(save(root, { id: PNPM.id, text: 'Always pnpm, never npm.', why: 'b' }).status, 0);
  rules.save(root, { id: 'b', text: 'Publish with npm.' });
  const { status, stderr } = save(root, { id: PNPM.id, text: 'Use pnpm, not npm.', why: 'b' });
  assert.strictEqual(status, 1);
  assert.match(stderr, /- b: /);
});

test('distinct: yes saves, and can go with replaces', (t) => {
  const root = project(t);
  rules.save(root, { id: 'a', text: 'deploy alpha' });
  rules.save(root, { id: 'b', text: 'deploy beta' });
  assert.match(save(root, { text: 'deploy gamma', why: 'b', distinct: 'no' }).stderr, /distinct is "yes"/);
  assert.deepStrictEqual(active(root), ['a', 'b']);
  assert.strictEqual(save(root, { text: 'deploy gamma', why: 'b', distinct: 'yes', replaces: 'a' }).status, 0);
  assert.deepStrictEqual(active(root), ['b', 'deploy-gamma']);
});

test('replaces retires one or several rules', (t) => {
  const root = project(t);
  rules.save(root, { id: 'use-npm', text: 'Use npm' });
  rules.save(root, { id: 'npm-ci', text: 'Run npm ci' });
  const { status, stdout } = save(root, { text: 'Use pnpm, not npm.', why: `token ${fake.github}`, replaces: ['use-npm', 'npm-ci'] });
  assert.deepStrictEqual([status, stdout], [0, 'saved use-pnpm-not-npm .claude/rules/dolph/use-pnpm-not-npm.md; retired use-npm, npm-ci\n']);
  assert.deepStrictEqual(active(root), ['use-pnpm-not-npm']);
  for (const id of ['use-npm', 'npm-ci']) {
    assert.match(read(root, `.claude/dolph/retired/${id}.md`), /retired_why: "replaced by use-pnpm-not-npm"/);
  }
  const saved = read(root, '.claude/rules/dolph/use-pnpm-not-npm.md');
  assert.ok(saved.includes('[redacted]') && !saved.includes(fake.github));
});

test('a bad replaces changes nothing', (t) => {
  const root = project(t);
  rules.save(root, { id: 'a', text: 'deploy alpha' });
  for (const [input, reason] of [
    [{ text: 'x', why: 'y', replaces: 'no-such-rule' }, /no rule with id "no-such-rule"/],
    [{ text: 'x', why: 'y', id: 'a', replaces: 'a' }, /same rule/],
  ]) {
    const { status, stderr } = save(root, input);
    assert.strictEqual(status, 1);
    assert.match(stderr, reason);
  }
  assert.deepStrictEqual(rules.list(root).map((r) => r.text), ['deploy alpha']);
});

test('a long and related rule is told the limit, not the related rules', (t) => {
  const root = project(t);
  rules.save(root, PNPM);
  const { status, stderr } = save(root, { text: `pnpm ${'x'.repeat(400)}`, why: 'b' });
  assert.strictEqual(status, 1);
  assert.match(stderr, /400 characters/);
  assert.ok(!stderr.includes(PNPM.id), stderr);
});

test('forbid and enforce: saved, kept on update, lifted only by name', (t) => {
  const root = project(t);
  assert.match(save(root, { text: 'Use pnpm.', why: 'b', enforce: 'block' }).stderr, /block needs a forbid/);
  assert.deepStrictEqual(rules.list(root), []);
  const rule = { text: 'Use pnpm.', why: 'b', forbid: 'bash: \\bnpm test\\b' };
  assert.strictEqual(save(root, { ...rule, enforce: 'block' }).status, 0);
  const now = () => rules.list(root)[0];
  assert.deepStrictEqual([now().forbid, now().enforce], [rule.forbid, 'block']);
  assert.strictEqual(save(root, { ...rule, id: 'use-pnpm', why: 'new' }).status, 0);
  assert.strictEqual(now().enforce, 'block');
  enforcement.count(root, now());
  assert.strictEqual(save(root, { ...rule, id: 'use-pnpm', enforce: 'remind' }).status, 0);
  assert.strictEqual(now().enforce, 'remind');
  assert.strictEqual(JSON.parse(read(root, '.dolph/state.json')).breaks['use-pnpm'], undefined);
});

test('a CLAUDE.md line on the same topic holds the save and is left alone', (t) => {
  const own = `# Setup\n\n- Use npm for installs, token ${fake.github}\n\n\`\`\`\nnpm ci\n\`\`\`\n`;
  const root = project(t, { 'CLAUDE.md': own });
  const input = { text: 'Use pnpm for installs, never npm', why: 'lockfile' };
  const refused = save(root, input);
  assert.strictEqual(refused.status, 1);
  assert.match(refused.stderr, /CLAUDE\.md:3: Use npm for installs/);
  assert.ok(!refused.stderr.includes(fake.github) && !refused.stderr.includes('CLAUDE.md:6'));
  assert.strictEqual(save(root, { ...input, distinct: 'yes' }).status, 0);
  assert.strictEqual(read(root, 'CLAUDE.md'), own);
});
