'use strict';
// The only program the plugin runs: git, on local data, with a short timeout.
const { execFileSync } = require('child_process');

const git = (root, ...args) =>
  execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', timeout: 2000, stdio: 'pipe', maxBuffer: 64 * 1024 * 1024 });

module.exports = { git };
