'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { readBlock, writeBlock } = require('../scripts/lib/claudemd');
const { project, read, fake } = require('./helpers');

// The user's own text, including something our patterns would mask if it were ours.
const own = '# Project\n\nAPI_KEY=leave-my-text-alone\n';

test('appends the block and leaves earlier text byte-identical', (t) => {
  const root = project(t, { 'CLAUDE.md': own });
  writeBlock(root, ['- one']);
  assert.strictEqual(read(root, 'CLAUDE.md'), `${own}\n<!-- dolph:start -->\n- one\n<!-- dolph:end -->\n`);
});

test('replaces only what is between the markers', (t) => {
  const after = '\n## After\ntext without newline';
  const root = project(t, { 'CLAUDE.md': `${own}<!-- dolph:start -->\n- old\n<!-- dolph:end -->${after}` });
  writeBlock(root, ['- new', `- token ${fake.github} <!-- dolph:end -->`]);
  assert.strictEqual(
    read(root, 'CLAUDE.md'),
    `${own}<!-- dolph:start -->\n- new\n- token [redacted] \n<!-- dolph:end -->${after}`,
  );
  assert.deepStrictEqual(readBlock(root), ['- new', '- token [redacted] ']);
});

test('creates CLAUDE.md holding only the block', (t) => {
  const root = project(t);
  writeBlock(root, ['- one']);
  assert.strictEqual(read(root, 'CLAUDE.md'), '<!-- dolph:start -->\n- one\n<!-- dolph:end -->\n');
});

test('a lone marker throws and changes nothing', (t) => {
  const broken = `${own}<!-- dolph:start -->\n`;
  const root = project(t, { 'CLAUDE.md': broken });
  assert.throws(() => writeBlock(root, ['- one']), /broken markers/);
  assert.strictEqual(read(root, 'CLAUDE.md'), broken);
});
