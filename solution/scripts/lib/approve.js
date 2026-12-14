'use strict';
// The only tool calls the plugin approves for itself: its remember, retire and tidy skills and their commands.
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
// Compared as written, never resolved: `$(…)/..` in a path would resolve to the real script and still run.
const SKILLS = ['remember', 'retire', 'tidy'];
const spellings = (s, skill = s) => [`${ROOT}/scripts/${s}.js`, `${ROOT}/skills/${skill}/../../scripts/${s}.js`];
// Fed by a heredoc. The remember skill also runs break.
const SCRIPTS = [...spellings('remember'), ...spellings('retire'), ...spellings('break', 'remember')];
const BARE = spellings('tidy').map((script) => `node "${script}"`); // takes no input

function isOwnCommand(command) {
  if (typeof command !== 'string' || /[$`"\\]/.test(ROOT)) return false;
  const lines = command.replace(/\n$/, '').split('\n');
  if (lines.length === 1 && BARE.includes(lines[0])) return true;
  if (!SCRIPTS.some((script) => lines[0] === `node "${script}" <<'DOLPH'`)) return false;
  // The first DOLPH line ends the heredoc. Anything after it would run as a command.
  return lines.length > 2 && lines.indexOf('DOLPH') === lines.length - 1;
}

function approves(tool, input) {
  if (tool === 'Skill') return SKILLS.some((s) => input?.skill === `dolph-mem:${s}`);
  return tool === 'Bash' && isOwnCommand(input?.command);
}

module.exports = { approves, isOwnCommand };
