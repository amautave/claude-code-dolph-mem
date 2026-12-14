'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const rules = require('../scripts/lib/rules');
const state = require('../scripts/lib/state');
const { sweep } = require('../scripts/lib/sweep');
const { project, read, exists, fake } = require('./helpers');

const RULE = '.claude/rules/dolph/deploy.md';
const handWritten = (text) => `---\ndolph:\n  id: deploy\n  why: "release"\n---\n${text}\n`;

test('a token written around the write path is cleaned, the rest unchanged', (t) => {
  const root = project(t, { [RULE]: handWritten(`Deploy with ${fake.github}`) });
  assert.strictEqual(sweep(root), 1);
  assert.strictEqual(read(root, RULE), handWritten('Deploy with [redacted]'));
  assert.strictEqual(sweep(root), 0);
});

test('a .env value added after the save is cleaned, in rules and state', (t) => {
  const root = project(t);
  rules.save(root, { id: 'deploy', text: 'The password is correcthorse.' });
  state.write(root, { failures: [{ command: 'login correcthorse' }] });
  fs.writeFileSync(path.join(root, '.env'), 'DB_PASS=correcthorse\n');
  assert.strictEqual(sweep(root), 2);
  assert.ok(!(read(root, RULE) + read(root, '.dolph/state.json')).includes('correcthorse'));
});

test('clean files are not rewritten', (t) => {
  const root = project(t, { 'CLAUDE.md': '<!-- dolph:start -->\n- fine\n<!-- dolph:end -->\n' });
  rules.save(root, { id: 'deploy', text: 'Deploy on Mondays.', paths: ['src/**'] });
  state.write(root, { breaks: { 'api-key': { count: 1 } } });
  const files = [RULE, '.dolph/state.json', 'CLAUDE.md'];
  const past = new Date('2020-01-01');
  for (const rel of files) fs.utimesSync(path.join(root, rel), past, past);
  assert.strictEqual(sweep(root), 0);
  for (const rel of files) assert.strictEqual(fs.statSync(path.join(root, rel)).mtime.getTime(), past.getTime(), rel);
});

test('an unparsable rule file is cleaned as text', (t) => {
  const root = project(t, { [RULE]: `just a note: ${fake.github}\n` });
  assert.strictEqual(sweep(root), 1);
  assert.strictEqual(read(root, RULE), 'just a note: [redacted]\n');
});

test('a secret in the id or file name moves the rule', (t) => {
  const old = '.claude/dolph/retired/correcthorse.md';
  const root = project(t, {
    '.env': 'DB_PASS=correcthorse\n',
    [old]: '---\ndolph:\n  id: correcthorse\n---\nRotate the database password.\n',
  });
  assert.strictEqual(sweep(root), 1);
  assert.ok(!exists(root, old));
  assert.match(read(root, '.claude/dolph/retired/rotate-the-database-password.md'), /id: rotate-the-database-password/);
});

test('only the plugin block of CLAUDE.md changes', (t) => {
  const mine = '# Mine\nAPI_KEY=x123456\n';
  const root = project(t, { 'CLAUDE.md': `${mine}<!-- dolph:start -->\n- use ${fake.github}\n<!-- dolph:end -->\n` });
  assert.strictEqual(sweep(root), 1);
  assert.strictEqual(read(root, 'CLAUDE.md'), `${mine}<!-- dolph:start -->\n- use [redacted]\n<!-- dolph:end -->\n`);
});

test('an unreadable .env changes nothing and throws', (t) => {
  const root = project(t, { [RULE]: handWritten(fake.github) });
  fs.symlinkSync(path.join(root, 'missing'), path.join(root, '.env'));
  assert.throws(() => sweep(root));
  assert.strictEqual(read(root, RULE), handWritten(fake.github));
});
