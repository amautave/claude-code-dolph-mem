'use strict';
// The only module that changes files. Everything the plugin keeps goes through here.
const fs = require('fs');
const path = require('path');
const { redact } = require('./redact');

// realpath of the nearest existing ancestor, plus the rest. A dangling symlink throws.
function realTarget(target) {
  const rest = [];
  let current = target;
  while (!fs.lstatSync(current, { throwIfNoEntry: false })) {
    rest.unshift(path.basename(current));
    current = path.dirname(current);
  }
  return path.join(fs.realpathSync(current), ...rest);
}

const DIRS = [['.claude', 'rules', 'dolph'], ['.claude', 'dolph', 'rules'], ['.claude', 'dolph', 'retired'], ['.dolph']];

const inMemory = (root, target) => DIRS.some((dir) => target.startsWith(path.join(root, ...dir) + path.sep));

// The plugin never writes CLAUDE.md, but Claude's own edits to it are still checked for secrets.
const guarded = (root, target) => target === path.join(root, 'CLAUDE.md') || inMemory(root, target);

// Never throws. True by name or by where it resolves: the edit guard must not miss a linked CLAUDE.md.
function isMemoryPath(root, rel) {
  if (guarded(path.resolve(root), path.resolve(root, rel))) return true;
  try {
    return guarded(fs.realpathSync(root), realTarget(path.resolve(root, rel)));
  } catch {
    return false;
  }
}

// Writes go by where the path resolves, so a link cannot lead them outside.
function allowed(root, rel) {
  const real = realTarget(path.resolve(root, rel));
  if (!inMemory(fs.realpathSync(root), real)) throw new Error(`dolph: refusing to touch ${rel}`);
  return real;
}

function safeWrite(root, rel, text) {
  const target = allowed(root, rel);
  if (redact(rel, root) !== rel) throw new Error('dolph: refusing a file name that holds a secret');
  const content = redact(text, root);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  const tmp = `${target}.tmp-${process.pid}`;
  try {
    fs.writeFileSync(tmp, content, { flag: 'wx' });
    fs.renameSync(tmp, target);
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}

function safeRemove(root, rel) {
  fs.rmSync(allowed(root, rel), { force: true });
}

module.exports = { safeWrite, safeRemove, isMemoryPath };
