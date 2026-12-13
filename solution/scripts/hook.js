'use strict';
// One entry for every hook: node hook.js <Event>. Fails open: exit 0, no stdout, on any problem.
const fs = require('fs');

// Later changes add their handlers here.
const handlers = {
  SessionStart() {},
  UserPromptSubmit() {},
  PreToolUse() {},
  PostToolUse() {},
  Stop() {},
};

function debug(msg) {
  if (process.env.DOLPH_DEBUG === '1') process.stderr.write(`dolph: ${msg}\n`);
}

try {
  const event = process.argv[2];
  const input = JSON.parse(fs.readFileSync(0, 'utf8'));
  debug(event);
  if (Object.hasOwn(handlers, event)) handlers[event](input);
} catch (err) {
  debug(err.message);
}
