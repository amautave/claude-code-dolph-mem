'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const rules = require('../scripts/lib/rules');
const { project, read, exists } = require('./helpers');

const SCRIPT = path.join(__dirname, '..', 'scripts', 'retire.js');
const run = (root, input) =>
  spawnSync(process.execPath, [SCRIPT], { input, encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: root } });

function saved(t) {
  const root = project(t);
  rules.save(root, { text: 'Legacy frozen' });
  return root;
}

test('retire and keep say what they did', (t) => {
  const root = saved(t);
  assert.strictEqual(run(root, 'keep: legacy-frozen\nwhy: still on\n').stdout, 'kept legacy-frozen\n');
  assert.strictEqual(read(root, '.dolph/state.json').match(/legacy-frozen#/g).length, 1);
  const { status, stdout } = run(root, 'retire: legacy-frozen\nwhy: the rewrite shipped\n');
  assert.deepStrictEqual([status, stdout], [0, 'retired legacy-frozen .claude/dolph/retired/legacy-frozen.md\n']);
  assert.match(read(root, '.claude/dolph/retired/legacy-frozen.md'), /retired_why: "the rewrite shipped"/);
});

test('bad input exits non-zero and changes nothing', (t) => {
  const root = saved(t);
  const files = () => fs.readdirSync(root, { recursive: true }).sort();
  const before = files();
  for (const [input, reason] of [
    ['retire: no-such-rule\nwhy: x', /no rule/],
    ['keep: no-such-rule\nwhy: x', /no rule/],
    ['retire: legacy-frozen\nkeep: legacy-frozen\nwhy: x', /exactly one/],
    ['why: x', /exactly one/],
    ['retire: legacy-frozen', /why is required/],
    ['retire: legacy-frozen\ntext: y\nwhy: x', /line 2/],
  ]) {
    const { status, stderr } = run(root, input);
    assert.strictEqual(status, 1, input);
    assert.match(stderr, reason);
  }
  assert.deepStrictEqual(files(), before);
  assert.ok(!exists(root, '.claude/dolph'));
});
