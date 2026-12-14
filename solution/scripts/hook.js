'use strict';
// One entry for every hook: node hook.js <Event>. Fails open: exit 0, no stdout, on any problem.
const fs = require('fs');
const rules = require('./lib/rules');
const { projectRoot } = require('./lib/project');
const { looksLikeDecision, looksLikeBreak, indexText, NUDGE, BREAK_NUDGE } = require('./lib/capture');
const { approves } = require('./lib/approve');
const recall = require('./lib/recall');
const retire = require('./lib/retire');
const failures = require('./lib/failures');
const hygiene = require('./lib/hygiene');
const enforce = require('./lib/enforce');
const model = require('./lib/model');
const { sweep } = require('./lib/sweep');
const { redactor } = require('./lib/redact');
const { isMemoryPath } = require('./lib/write');

const context = (text) => text && { additionalContext: text };
const APPROVED = { permissionDecision: 'allow', permissionDecisionReason: 'dolph-mem updating its rules' };
const deny = (reason) => ({ permissionDecision: 'deny', permissionDecisionReason: reason });

// The tools scoped rules watch, and the input field that says what they touch.
const TARGET = {
  Read: 'file_path',
  Edit: 'file_path',
  Write: 'file_path',
  MultiEdit: 'file_path',
  NotebookEdit: 'notebook_path',
  Bash: 'command',
};

// Never blocks the rest of the hook.
function cleanStored(root) {
  try {
    return sweep(root);
  } catch (err) {
    debug(err.message);
    return 0;
  }
}

function sessionStart(input) {
  const root = projectRoot(input);
  const cleaned = cleanStored(root); // first, so later steps read clean files
  const report = retire.report(retire.sweep(root)); // first, so retired rules are left out below
  const all = rules.list(root);
  // Claude Code has just loaded the project-wide rules. Anything shown before a compact or clear is forgotten.
  if (input.session_id) recall.reset(root, input.session_id, all.filter(recall.isWide));
  const note = cleaned > 0 && `dolph-mem: cleaned secrets from ${cleaned} stored files.`;
  return context([indexText(all), report, hygiene.sizeNote(all), note].filter(Boolean).join('\n\n'));
}

// Task rules the model says fit a prompt that no pattern matched.
function judged(root, session, all, prompt) {
  const open = recall.unseen(root, session, all.filter((r) => r.match?.startsWith('prompt:')));
  const ids = model.pick(
    root,
    `Which project rules apply to this request?\nRequest: ${prompt}`,
    open.map((r) => [r.id, `${r.text} (when: ${r.match})`]),
  );
  return open.filter((r) => ids?.includes(r.id));
}

function userPrompt(input) {
  const { prompt, session_id: session } = input;
  const root = projectRoot(input);
  const all = rules.list(root);
  const matched = recall.forText(all, 'prompt', prompt);
  const tasks = matched.length ? matched : judged(root, session, all, prompt);
  // Untracked, project-wide rules would repeat on every prompt.
  const found = [...tasks, ...(session ? all.filter(recall.isWide) : [])];
  const fresh = recall.unseen(root, session, found);
  if (fresh.length && session) recall.add(root, session, fresh);
  const parts = [
    looksLikeDecision(prompt) && NUDGE,
    looksLikeBreak(prompt) && BREAK_NUDGE,
    fresh.length > 0 && recall.format('dolph-mem: project rules for this prompt:', fresh),
  ];
  return context(parts.filter(Boolean).join('\n\n'));
}

// Every launch is queued while task rules exist, also with no match: else one would take its sibling's rules.
function queueTask(input) {
  const { session_id: session, tool_input: args, tool_use_id: id } = input;
  if (!session) return;
  const root = projectRoot(input);
  const tasks = rules.list(root).filter((r) => r.match?.startsWith('prompt:'));
  if (!tasks.length) return;
  const keys = recall.forText(tasks, 'prompt', args?.prompt).map(recall.keyOf);
  recall.queue(root, session, { type: args?.subagent_type || 'general-purpose', keys, id });
}

function subagentStart(input) {
  const { session_id: session, agent_type: type } = input;
  if (!session) return;
  const root = projectRoot(input);
  const launch = recall.take(root, session, (entry) => entry.type === type);
  if (!launch?.keys.length) return;
  const found = rules.list(root).filter((r) => launch.keys.includes(recall.keyOf(r)));
  if (!found.length) return;
  recall.add(root, recall.contextOf(input), found);
  return context(recall.format('dolph-mem: project rules for this task:', found));
}

// Counts a break of each rule that was already shown. Returns the warnings, and the rules this turned into blocks.
function countBreaks(root, broken) {
  const warnings = [];
  const escalated = [];
  for (const rule of broken) {
    try {
      const { count, blocked } = enforce.count(root, rule);
      if (blocked) escalated.push(rule);
      else if (count < enforce.BLOCK_AFTER) warnings.push(enforce.warning(rule, count));
    } catch {
      // state that cannot be written: no count, no deny
    }
  }
  return { warnings, escalated };
}

// The new text each editing tool would write.
const NEW_TEXT = {
  Write: (args) => [args.content],
  Edit: (args) => [args.new_string],
  MultiEdit: (args) => args.edits.map((edit) => edit.new_string),
  NotebookEdit: (args) => [args.new_source],
};

const SECRET_EDIT =
  'dolph-mem: this would store a secret in a memory file. Save rules with the remember command, which masks secrets, or leave the value out.';

// A direct edit that would put a secret in a memory file. Also true when that can't be checked.
function storesSecret(input) {
  const { tool_name: tool, tool_input: args } = input;
  if (!Object.hasOwn(NEW_TEXT, tool)) return false;
  const root = projectRoot(input);
  const file = args?.[TARGET[tool]];
  if (typeof file !== 'string' || !isMemoryPath(root, file)) return false;
  try {
    const clean = redactor(root);
    return NEW_TEXT[tool](args).some((text) => typeof text === 'string' && clean(text) !== text);
  } catch {
    return true;
  }
}

function preToolUse(input) {
  const { tool_name: tool, tool_input: args } = input;
  const session = recall.contextOf(input);
  if (approves(tool, args)) return APPROVED;
  if (storesSecret(input)) return deny(SECRET_EDIT);
  if (tool === 'Agent') return queueTask(input); // no decision: the launch stays as it is
  if (!Object.hasOwn(TARGET, tool)) return;
  const root = projectRoot(input);
  const all = rules.list(root);
  const broken = enforce.forCall(all, root, tool, args);
  const blocked = broken.filter((r) => r.enforce === 'block');
  if (blocked.length) return deny(enforce.blockReason(blocked)); // needs no state
  // Claude Code loads project-wide rules, so a subagent knows them once its session does.
  const knows = (r) => (session && recall.isWide(r) ? recall.sessionOf(session) : session);
  const unshown = broken.filter((r) => recall.unseen(root, knows(r), [r]).length);
  const { warnings, escalated } = session
    ? countBreaks(root, broken.filter((r) => !unshown.includes(r)))
    : { warnings: [], escalated: [] };
  if (escalated.length) return deny(enforce.blockReason(escalated));

  const target = args?.[TARGET[tool]];
  const found = tool === 'Bash' ? recall.forText(all, 'bash', target) : recall.forFile(all, root, target);
  const fresh = recall.unseen(root, session, [...new Set([...found, ...unshown])]);
  const note = warnings.join('\n');
  if (!fresh.length) return context(note);
  const what = tool === 'Bash' ? 'command' : 'file';
  const withNote = (text) => [text, note].filter(Boolean).join('\n\n');
  // Context only arrives after the tool ran, so anything that changes things is held once. Never untracked.
  const saved = session && recall.add(root, session, fresh);
  if (!saved || tool === 'Read') return context(withNote(recall.format(`dolph-mem: project rules for this ${what}:`, fresh)));
  const reason = recall.format(`${recall.HELD}. Project rules apply to this ${what}:`, fresh);
  return deny(withNote(`${reason}\nFollow them, then run the call again. It will not be held again this session.`));
}

function postToolUseFailure(input) {
  const { tool_name: tool, tool_input: args, error, is_interrupt: interrupted } = input;
  if (tool === 'Agent') {
    // No subagent started, so its rules must not reach a later one.
    if (input.session_id) recall.take(projectRoot(input), input.session_id, (entry) => entry.id === input.tool_use_id);
    return;
  }
  if (tool !== 'Bash' || interrupted) return;
  failures.log(projectRoot(input), recall.contextOf(input), args?.command, error);
}

// A background command has not finished, so it has not passed.
function postToolUse(input) {
  const { tool_name: tool, tool_input: args, tool_response: response } = input;
  if (tool !== 'Bash' || args?.run_in_background || response?.interrupted) return;
  const root = projectRoot(input);
  const context = recall.contextOf(input);
  const failed = failures.hidden(args?.command, response);
  if (failed) failures.log(root, context, args.command, failed);
  else failures.succeed(root, context, args?.command);
}

function stop(input) {
  const root = projectRoot(input);
  cleanStored(root);
  if (input.stop_hook_active) return;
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
  SubagentStart: subagentStart,
  Stop: stop,
};

// Sent instead when the redactor cannot be built: a block must hold, and this carries no data.
const UNCHECKED = `${recall.BLOCKED}. Details are left out because a .env file cannot be read. Fix its permissions, then try again.`;

// Everything printed for Claude is redacted, string by string, before JSON escaping can hide a value.
function print(event, input, output) {
  const body = (fields) => fields.top || { hookSpecificOutput: { hookEventName: event, ...fields } };
  let json;
  try {
    const clean = redactor(projectRoot(input));
    json = JSON.stringify(body(output), (key, value) => (typeof value === 'string' ? clean(value) : value));
  } catch (err) {
    if (output.permissionDecision !== 'deny') throw err;
    json = JSON.stringify(body(deny(UNCHECKED)));
  }
  process.stdout.write(json);
}

function debug(msg) {
  if (process.env.DOLPH_DEBUG === '1') process.stderr.write(`dolph: ${msg}\n`);
}

try {
  if (process.env.DOLPH_CHILD) process.exit(0); // inside the plugin's own model call
  const event = process.argv[2];
  const input = JSON.parse(fs.readFileSync(0, 'utf8'));
  debug(event);
  const output = Object.hasOwn(handlers, event) && handlers[event](input);
  if (output) print(event, input, output);
} catch (err) {
  debug(err.message);
}
