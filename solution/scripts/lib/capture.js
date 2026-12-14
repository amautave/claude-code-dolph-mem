'use strict';
// What the hooks tell Claude: a nudge to save a decision, and an index of what is saved.

const DECISION = [
  /\bfrom now on\b/,
  /\bgoing forward\b/,
  /\bfrom here on\b/,
  /\b(always|never)\b/,
  /\bdon['’]?t ever\b/,
  /\bwe (decided|agreed|chose|settled on)\b/,
  /\blet['’]?s (always|never|stick to|standardi[sz]e)\b/,
  /\bremember (that|to|this)\b/,
  /\b(use|prefer) \S+ (instead of|over|rather than)\b/,
  /\bmake (it|this) a rule\b/,
];

const NUDGE =
  'dolph-mem: this message may state a lasting decision or rule. If it does, save it with the ' +
  'dolph-mem:remember skill, with why it was decided. If it is a one-off request, ignore this.';

const BREAK = [
  /\byou\b.*\bagain\b/,
  /\bi (told|asked) you\b/,
  /\byou forgot\b/,
  /\bdidn['’]?t i (say|tell)\b/,
  /\bstill (using|doing|editing|running)\b/,
];

const BREAK_NUDGE =
  'dolph-mem: this message may report that Claude broke an instruction again. If it is about a saved rule, or an ' +
  'instruction that should be one, record a break with the dolph-mem:remember skill ("When the user says a rule ' +
  'was broken"). Otherwise ignore this.';

const LIMIT = 20;
const CUT = 80;

const looksLike = (patterns) => (prompt) => {
  if (typeof prompt !== 'string' || prompt.trimStart().startsWith('/')) return false;
  const lower = prompt.toLowerCase();
  return patterns.some((pattern) => pattern.test(lower));
};

const looksLikeDecision = looksLike(DECISION);
const looksLikeBreak = looksLike(BREAK);

const short = (text) => {
  const line = text.replace(/\s+/g, ' ');
  return line.length > CUT ? `${line.slice(0, CUT)}…` : line;
};

// Project-wide rules are only counted: Claude Code already loads their text.
function indexText(rules) {
  if (!rules.length) return '';
  const scoped = rules.filter((r) => r.paths && r.paths.length);
  const matched = rules.filter((r) => r.match !== undefined && !scoped.includes(r));
  const wide = rules.length - scoped.length - matched.length;
  const lines = [
    `dolph-mem project memory: ${wide} project-wide ${wide === 1 ? 'rule is' : 'rules are'} loaded from .claude/rules/dolph/.`,
  ];
  if (scoped.length) {
    lines.push('Folder-scoped rules (load when you work on matching files):');
    for (const r of scoped.slice(0, LIMIT)) lines.push(`- ${r.id} [${r.paths.join(', ')}]: ${short(r.text)}`);
    if (scoped.length > LIMIT) lines.push(`…and ${scoped.length - LIMIT} more in .claude/rules/dolph/`);
  }
  if (matched.length) {
    const room = Math.max(LIMIT - scoped.length, 0); // one limit for both lists
    lines.push('Task and moment rules (shown when they match):');
    for (const r of matched.slice(0, room)) lines.push(`- ${r.id} [${r.match}]: ${short(r.text)}`);
    if (matched.length > room) lines.push(`…and ${matched.length - room} more in .claude/dolph/rules/`);
  }
  const blocked = rules.filter((r) => r.enforce === 'block' && r.forbid);
  if (blocked.length) {
    lines.push('Blocked (repeatedly broken, every matching action is denied; the user can lift one through the dolph-mem:remember skill):');
    for (const r of blocked) lines.push(`- ${r.id} [${r.forbid}]`);
  }
  lines.push('Save new lasting decisions with the dolph-mem:remember skill.');
  return lines.join('\n');
}

module.exports = { looksLikeDecision, looksLikeBreak, indexText, NUDGE, BREAK_NUDGE };
