'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const rules = require('../scripts/lib/rules');
const { project, read } = require('./helpers');

const SCRIPT = path.join(__dirname, '..', 'scripts', 'tidy.js');
const tidy = (root) => execFileSync(process.execPath, [SCRIPT], { encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: root } });
const snapshot = (root) =>
  fs.readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => path.relative(root, path.join(e.parentPath || e.path, e.name)))
    .sort()
    .map((f) => [f, read(root, f)]);

test('clean project is tidy', (t) => {
  const root = project(t);
  rules.save(root, { text: 'Use pnpm' });
  assert.strictEqual(tidy(root), 'dolph-mem: rules are tidy.\n');
});

test('lists a related pair and a long rule, changes nothing', (t) => {
  const long = `---\ndolph:\n  id: long\n---\n${'z'.repeat(600)}\n`;
  const root = project(t, { '.claude/rules/dolph/long.md': long });
  rules.save(root, { id: 'use-npm', text: 'Use npm' });
  rules.save(root, { id: 'use-pnpm-not-npm', text: 'Use pnpm, not npm.' });
  const before = snapshot(root);
  const out = tidy(root);
  assert.match(out, /- use-npm: Use npm\n {2}use-pnpm-not-npm: Use pnpm, not npm\./);
  assert.match(out, /over 400 characters:\n- long \(600\)/);
  assert.deepStrictEqual(snapshot(root), before);
});

test('15 pairs list 10', (t) => {
  const root = project(t);
  for (const n of [1, 2, 3, 4, 5, 6]) rules.save(root, { id: `r${n}`, text: `deploy ${n}` });
  const out = tidy(root);
  assert.strictEqual(out.match(/^- /gm).length, 10);
  assert.match(out, /and 5 more pairs/);
});
