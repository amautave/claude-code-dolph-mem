'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { safeWrite, safeRemove, isMemoryPath } = require('../scripts/lib/write');
const { project, read, exists, fake } = require('./helpers');

test('writes redacted content to a memory location', (t) => {
  const root = project(t);
  safeWrite(root, '.dolph/note', `key ${fake.github}`);
  assert.strictEqual(read(root, '.dolph/note'), 'key [redacted]');
});

test('the match rule folder is writable, the rest of .claude/dolph is not', (t) => {
  const root = project(t);
  safeWrite(root, '.claude/dolph/rules/x.md', 'x');
  assert.strictEqual(read(root, '.claude/dolph/rules/x.md'), 'x');
  for (const rel of ['.claude/dolph/x.md', '.claude/dolph/rules/../x.md']) {
    assert.throws(() => safeWrite(root, rel, 'x'), /refusing/, rel);
  }
});

test('refuses targets outside the memory locations', (t) => {
  const root = project(t, { '.claude/settings.json': '{}' });
  for (const rel of ['.claude/rules/dolph/../../settings.json', 'README.md', '../outside', '.dolph']) {
    assert.throws(() => safeWrite(root, rel, 'x'), /refusing/, rel);
    assert.throws(() => safeRemove(root, rel), /refusing/, rel);
  }
  assert.strictEqual(read(root, '.claude/settings.json'), '{}');
});

test('refuses to go through symlinks that leave the memory locations', (t) => {
  const root = project(t, { 'src/keep': 'mine', 'AGENTS.md': 'mine' });
  fs.symlinkSync(path.join(root, 'src'), path.join(root, '.dolph'));
  fs.symlinkSync(path.join(root, 'AGENTS.md'), path.join(root, 'CLAUDE.md'));
  assert.throws(() => safeWrite(root, '.dolph/keep', 'x'), /refusing/);
  assert.throws(() => safeWrite(root, 'CLAUDE.md', 'x'), /refusing/);
  assert.strictEqual(read(root, 'src/keep') + read(root, 'AGENTS.md'), 'minemine');
});

test('refuses a file name that holds a secret', (t) => {
  const root = project(t, { '.env': 'PASS=correcthorse\n' });
  assert.throws(() => safeWrite(root, '.dolph/correcthorse', 'x'), /file name/);
});

test('nothing is written when redaction fails', (t) => {
  const root = project(t);
  fs.symlinkSync(path.join(root, 'missing'), path.join(root, '.env'));
  assert.throws(() => safeWrite(root, '.dolph/note', 'x'));
  assert.ok(!exists(root, '.dolph'));
});

test('the retired folder is writable, the rest of .claude/dolph is not', (t) => {
  const root = project(t);
  safeWrite(root, '.claude/dolph/retired/x.md', 'x');
  assert.strictEqual(read(root, '.claude/dolph/retired/x.md'), 'x');
  assert.throws(() => safeWrite(root, '.claude/dolph/other.md', 'x'), /refusing/);
});

test('CLAUDE.md is not a write target', (t) => {
  const root = project(t, { 'CLAUDE.md': 'mine' });
  assert.throws(() => safeWrite(root, 'CLAUDE.md', 'x'), /refusing/);
  assert.strictEqual(read(root, 'CLAUDE.md'), 'mine');
});

test('isMemoryPath names the memory locations and never throws', (t) => {
  const root = project(t, { 'AGENTS.md': 'mine' });
  const yes = ['.claude/rules/dolph/x.md', '.claude/dolph/rules/x.md', '.claude/dolph/retired/x.md', '.dolph/state.json', 'CLAUDE.md'];
  for (const rel of yes) assert.strictEqual(isMemoryPath(root, rel), true, rel);
  assert.strictEqual(isMemoryPath(root, path.join(root, 'CLAUDE.md')), true);
  for (const rel of ['.claude/settings.json', 'src/x.js', '../CLAUDE.md', 'AGENTS.md']) {
    assert.strictEqual(isMemoryPath(root, rel), false, rel);
  }
  // A linked CLAUDE.md and a dangling link still count by name.
  fs.symlinkSync(path.join(root, 'AGENTS.md'), path.join(root, 'CLAUDE.md'));
  fs.symlinkSync(path.join(root, 'missing'), path.join(root, '.dolph'));
  assert.strictEqual(isMemoryPath(root, 'CLAUDE.md'), true);
  assert.strictEqual(isMemoryPath(root, '.dolph/x'), true);
});
