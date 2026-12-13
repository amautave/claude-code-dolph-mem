'use strict';
// The plugin's own block in the project's CLAUDE.md. Nothing outside it changes.
const fs = require('fs');
const path = require('path');
const { safeWrite } = require('./write');

const START = '<!-- dolph:start -->';
const END = '<!-- dolph:end -->';

function read(root) {
  let content = '';
  try {
    content = fs.readFileSync(path.join(root, 'CLAUDE.md'), 'utf8');
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
  }
  const start = content.indexOf(START);
  const end = content.indexOf(END);
  if (start === -1 && end === -1) return { content };
  // A lone or reversed marker: don't guess, the user's text is at stake.
  if (start === -1 || end < start) throw new Error('dolph: broken markers in CLAUDE.md');
  return { content, from: start + START.length, to: end };
}

function readBlock(root) {
  const { content, from, to } = read(root);
  return from === undefined ? [] : content.slice(from, to).split(/\r?\n/).filter(Boolean);
}

function writeBlock(root, lines) {
  const { content, from, to } = read(root);
  const body = lines.map((l) => l.split(START).join('').split(END).join('') + '\n').join('');
  safeWrite(root, 'CLAUDE.md', body, (clean) => {
    if (from !== undefined) return `${content.slice(0, from)}\n${clean}${content.slice(to)}`;
    const gap = !content ? '' : content.endsWith('\n') ? '\n' : '\n\n';
    return `${content}${gap}${START}\n${clean}${END}\n`;
  });
}

module.exports = { readBlock, writeBlock };
