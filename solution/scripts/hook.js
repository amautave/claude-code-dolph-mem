'use strict';
// One entry for every hook: node hook.js <Event>. Fails open: exit 0, no stdout, on any problem.
const fs = require('fs');
const rules = require('./lib/rules');
const { projectRoot } = require('./lib/project');
const { looksLikeDecision, indexText, NUDGE } = require('./lib/capture');
const { approves } = require('./lib/approve');
const recall = require('./lib/recall');
const retire = require('./lib/retire');
const failures = require('./lib/failures');
const hygiene = require('./lib/hygiene');

const context = (text) => text && { additionalContext: text };
const APPROVED = { permissionDecision: 'allow', permissionDecisionReason: 'dolph-mem updating its rules' };

// The tools scoped rules watch, and the input field that says what they touch.
const TARGET = {
  Read: 'file_path',
  Edit: 'file_path',
  Write: 'file_path',
  MultiEdit: 'file_path',
  NotebookEdit: 'notebook_path',
  Bash: 'command',
};

function sessionStart(input) {
  const root = projectRoot(input);
  const report = retire.report(retire.sweep(root)); // first, so retired rules are left out below
  const all = rules.list(root);
  // Claude Code has just loaded the project-wide rules. Anything shown before a compact or clear is forgotten.
  if (input.session_id) recall.reset(root, input.session_id, all.filter(recall.isWide));
  return context([indexText(all), report, hygiene.sizeNote(all)].filter(Boolean).join('\n\n'));
}

function userPrompt(input) {
  const { prompt, session_id: session } = input;
  const root = projectRoot(input);
  const all = rules.list(root);
  // Untracked, project-wide rules would repeat on every prompt.
  const found = [...recall.forText(all, 'prompt', prompt), ...(session ? all.filter(recall.isWide) : [])];
  const fresh = recall.unseen(root, session, found);
  if (fresh.length && session) recall.add(root, session, fresh);
  const parts = [
    looksLikeDecision(prompt) && NUDGE,
    fresh.length > 0 && recall.format('dolph-mem: project rules for this prompt:', fresh),
  ];
  return context(parts.filter(Boolean).join('\n\n'));
}

function preToolUse(input) {
  const { tool_name: tool, tool_input: args } = input;
  const session = recall.contextOf(input);
  if (approves(tool, args)) return APPROVED;
  if (!Object.hasOwn(TARGET, tool)) return;
  const root = projectRoot(input);
  const all = rules.list(root);
  const target = args?.[TARGET[tool]];
  const found = tool === 'Bash' ? recall.forText(all, 'bash', target) : recall.forFile(all, root, target);
  const fresh = recall.unseen(root, session, found);
  if (!fresh.length) return;
  const what = tool === 'Bash' ? 'command' : 'file';
  // Context only arrives after the tool ran, so anything that changes things is held once. Never untracked.
  const saved = session && recall.add(root, session, fresh);
  if (!saved || tool === 'Read') return context(recall.format(`dolph-mem: project rules for this ${what}:`, fresh));
  const reason = recall.format(`${recall.HELD}. Project rules apply to this ${what}:`, fresh);
  return {
    permissionDecision: 'deny',
    permissionDecisionReason: `${reason}\nFollow them, then run the call again. It will not be held again this session.`,
  };
}

function postToolUseFailure(input) {
  const { tool_name: tool, tool_input: args, error, is_interrupt: interrupted } = input;
  if (tool !== 'Bash' || interrupted) return;
  failures.log(projectRoot(input), recall.contextOf(input), args?.command, error);
}

// A background command has not finished, so it has not passed.
function postToolUse(input) {
  const { tool_name: tool, tool_input: args, tool_response: response } = input;
  if (tool !== 'Bash' || args?.run_in_background || response?.interrupted) return;
  failures.succeed(projectRoot(input), recall.contextOf(input), args?.command);
}

function stop(input) {
  if (input.stop_hook_active) return;
  const root = projectRoot(input);
  const reason = failures.lesson(root, input.session_id, rules.list(root));
  return reason && { top: { decision: 'block', reason } };
}

// A handler returns the event's hookSpecificOutput fields, or `{ top }` for fields outside it, or nothing.
const handlers = {
  SessionStart: sessionStart,
  UserPromptSubmit: userPrompt,
  PreToolUse: preToolUse,
  PostToolUse: postToolUse,
  PostToolUseFailure: postToolUseFailure,
  Stop: stop,
};

function debug(msg) {
  if (process.env.DOLPH_DEBUG === '1') process.stderr.write(`dolph: ${msg}\n`);
}

try {
  const event = process.argv[2];
  const input = JSON.parse(fs.readFileSync(0, 'utf8'));
  debug(event);
  const output = Object.hasOwn(handlers, event) && handlers[event](input);
  if (output) {
    process.stdout.write(JSON.stringify(output.top || { hookSpecificOutput: { hookEventName: event, ...output } }));
  }
} catch (err) {
  debug(err.message);
}
