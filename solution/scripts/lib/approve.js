'use strict';
// The only tool calls the plugin approves for itself: its remember and retire skills and their commands.
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
// Compared as written, never resolved: `$(…)/..` in a path would resolve to the real script and still run.
const SKILLS = ['remember', 'retire'];
const SCRIPTS = SKILLS.flatMap((s) => [`${ROOT}/scripts/${s}.js`, `${ROOT}/skills/${s}/../../scripts/${s}.js`]);

function isOwnCommand(command) {
  if (typeof command !== 'string' || /[$`"\\]/.test(ROOT)) return false;
  const lines = command.replace(/\n$/, '').split('\n');
  if (!SCRIPTS.some((script) => lines[0] === `node "${script}" <<'DOLPH'`)) return false;
  // The first DOLPH line ends the heredoc. Anything after it would run as a command.
  return lines.length > 2 && lines.indexOf('DOLPH') === lines.length - 1;
}

function approves(tool, input) {
  if (tool === 'Skill') return SKILLS.some((s) => input?.skill === `dolph-mem:${s}`);
  return tool === 'Bash' && isOwnCommand(input?.command);
}

module.exports = { approves, isOwnCommand };
