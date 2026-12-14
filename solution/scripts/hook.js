'use strict';
// One entry for every hook: node hook.js <Event>. Fails open: exit 0, no stdout, on any problem.
const fs = require('fs');
const rules = require('./lib/rules');
const { projectRoot } = require('./lib/project');
const { looksLikeDecision, indexText, NUDGE } = require('./lib/capture');
const { approves } = require('./lib/approve');

const context = (text) => text && { additionalContext: text };
const APPROVED = { permissionDecision: 'allow', permissionDecisionReason: 'dolph-mem saving a rule' };

// A handler returns the event's hookSpecificOutput fields, or nothing. Later changes add theirs here.
const handlers = {
  SessionStart: (input) => context(indexText(rules.list(projectRoot(input)))),
  UserPromptSubmit: (input) => context(looksLikeDecision(input.prompt) ? NUDGE : ''),
  PreToolUse: (input) => approves(input.tool_name, input.tool_input) && APPROVED,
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
  const output = Object.hasOwn(handlers, event) && handlers[event](input);
  if (output) process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: event, ...output } }));
} catch (err) {
  debug(err.message);
}
