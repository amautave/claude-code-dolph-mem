'use strict';
// The only tool calls the plugin approves for itself: its remember skill and that skill's save command.
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
// Compared as written, never resolved: `$(…)/..` in a path would resolve to the real script and still run.
const SCRIPTS = [`${ROOT}/scripts/remember.js`, `${ROOT}/skills/remember/../../scripts/remember.js`];

function isSaveCommand(command) {
  if (typeof command !== 'string' || /[$`"\\]/.test(ROOT)) return false;
  const lines = command.replace(/\n$/, '').split('\n');
  if (!SCRIPTS.some((script) => lines[0] === `node "${script}" <<'DOLPH'`)) return false;
  // The first DOLPH line ends the heredoc. Anything after it would run as a command.
  return lines.length > 2 && lines.indexOf('DOLPH') === lines.length - 1;
}

function approves(tool, input) {
  if (tool === 'Skill') return input?.skill === 'dolph-mem:remember';
  return tool === 'Bash' && isSaveCommand(input?.command);
}

module.exports = { approves };
