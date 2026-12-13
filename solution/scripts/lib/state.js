'use strict';
// Local counters and logs, kept out of git.
const fs = require('fs');
const path = require('path');
const { redactor } = require('./redact');
const { safeWrite } = require('./write');

const FILE = path.join('.dolph', 'state.json');

function read(root) {
  try {
    const state = JSON.parse(fs.readFileSync(path.join(root, FILE), 'utf8'));
    return state && typeof state === 'object' && !Array.isArray(state) ? state : {};
  } catch {
    return {};
  }
}

function write(root, state) {
  const clean = redactor(root);
  // Strings are redacted before JSON escaping can hide a value from the patterns.
  const json = JSON.stringify(state, (key, value) => (typeof value === 'string' ? clean(value) : value), 2);
  safeWrite(root, path.join('.dolph', '.gitignore'), '*\n');
  safeWrite(root, FILE, `${json}\n`);
}

module.exports = { read, write };
