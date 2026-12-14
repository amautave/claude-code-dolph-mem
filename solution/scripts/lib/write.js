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

function allowed(root, rel) {
  const target = path.resolve(root, rel);
  const real = realTarget(target);
  const realRoot = fs.realpathSync(root);
  const inside = (...dir) => real.startsWith(path.join(realRoot, ...dir) + path.sep);
  const dirs = [['.claude', 'rules', 'dolph'], ['.claude', 'dolph', 'rules'], ['.claude', 'dolph', 'retired'], ['.dolph']];
  if (real !== path.join(realRoot, 'CLAUDE.md') && !dirs.some((dir) => inside(...dir))) {
    throw new Error(`dolph: refusing to touch ${rel}`);
  }
  return real;
}

// `wrap` places the redacted text inside content that isn't ours (the user's CLAUDE.md), left as it is.
function safeWrite(root, rel, text, wrap = (clean) => clean) {
  const target = allowed(root, rel);
  if (redact(rel, root) !== rel) throw new Error('dolph: refusing a file name that holds a secret');
  const content = wrap(redact(text, root));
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

module.exports = { safeWrite, safeRemove };
