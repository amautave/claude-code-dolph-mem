'use strict';
// The actions that break a rule, how often each was broken, and when a reminder becomes a block.
const rules = require('./rules');
const state = require('./state');
const recall = require('./recall');

const BLOCK_AFTER = 2;

const EDITS = { Edit: 'file_path', Write: 'file_path', MultiEdit: 'file_path', NotebookEdit: 'notebook_path' };

// The rules whose `forbid` matches this tool call.
function forCall(all, root, tool, args) {
  const bash = tool === 'Bash';
  if (!bash && !Object.hasOwn(EDITS, tool)) return [];
  const target = bash ? args?.command : recall.inProject(root, args?.[EDITS[tool]]);
  if (typeof target !== 'string') return [];
  return all.filter((r) => {
    const forbid = rules.forbidOf(r.forbid);
    if (!forbid || forbid.kind !== (bash ? 'bash' : 'edit')) return false;
    return (bash ? forbid.pattern : recall.globRegExp(forbid.glob)).test(target);
  });
}

// One more break. At the limit the rule file itself says block, so the whole team gets it through git.
function count(root, rule) {
  const all = state.read(root);
  const times = (Number.isInteger(all.breaks?.[rule.id]?.count) ? all.breaks[rule.id].count : 0) + 1;
  state.write(root, { ...all, breaks: { ...all.breaks, [rule.id]: { count: times, at: new Date().toISOString().slice(0, 10) } } });
  if (times < BLOCK_AFTER || !rules.forbidOf(rule.forbid)) return { count: times, blocked: false };
  try {
    rules.save(root, { ...rule, enforce: 'block' });
  } catch {
    return { count: times, blocked: false }; // fail open, the next break tries again
  }
  return { count: times, blocked: true };
}

function reset(root, id) {
  const all = state.read(root);
  if (!all.breaks?.[id]) return;
  const breaks = { ...all.breaks };
  delete breaks[id];
  state.write(root, { ...all, breaks });
}

// Never holds the command or file of the call.
const blockReason = (broken) =>
  [
    recall.format(`${recall.BLOCKED}. This action is denied because these rules were broken repeatedly:`, broken),
    'Do it another way, or ask the user. Only the user can lift the block: when they ask to, use the dolph-mem:remember skill to save the rule by id with `enforce: remind`.',
  ].join('\n');

const warning = (rule, times) =>
  `dolph-mem: break ${times} of ${BLOCK_AFTER} for rule ${rule.id} — ${rule.text} The next break blocks this action.`;

module.exports = { BLOCK_AFTER, forCall, count, reset, blockReason, warning };
