'use strict';
// Plain string checks that find rules worth a second look. Claude judges them: nothing here decides.
const fs = require('fs');
const path = require('path');
const { MAX_TEXT } = require('./rules');
const { isWide } = require('./recall');

const MAX_WIDE_RULES = 20;
const MAX_WIDE_CHARS = 4000;

// Words that say nothing about the topic. `use`, `not`, `never` and `always` are what make a contradiction.
const STOP = new Set(
  (
    'the and are was has have its use using used not never always instead rather than with without for from when ' +
    'where this that these those all any only must should don doesn before after every each into onto out off ' +
    'over under file files code but you your our can will may per via new then them they one also keep make'
  ).split(' '),
);

function words(text) {
  const found = new Set();
  for (const word of text.toLowerCase().split(/[^\p{L}\p{N}]+/u)) {
    const single = word.replace(/s$/, '');
    if (word.length >= 3 && !STOP.has(word) && !STOP.has(single)) found.add(single);
  }
  return found;
}

const shared = (a, b) => [...a].filter((word) => b.has(word)).length;

// Rules sharing a topic word with `text`, most shared words first.
function related(all, text, ignoreIds = []) {
  const topic = words(text);
  return all
    .filter((rule) => !ignoreIds.includes(rule.id))
    .map((rule) => ({ rule, count: shared(topic, words(rule.text)) }))
    .filter((found) => found.count > 0)
    .sort((a, b) => b.count - a.count || a.rule.id.localeCompare(b.rule.id))
    .map((found) => found.rule);
}

// Pairs, not groups: with a one-word filter, groups would chain most rules together.
function pairs(all) {
  const rows = [...all].sort((a, b) => a.id.localeCompare(b.id)).map((rule) => ({ rule, topic: words(rule.text) }));
  const found = [];
  rows.forEach((a, i) => {
    for (const b of rows.slice(i + 1)) {
      const count = shared(a.topic, b.topic);
      if (count) found.push({ a: a.rule, b: b.rule, count });
    }
  });
  return found.sort((x, y) => y.count - x.count); // stable: ties stay in id order
}

// The user's own instruction lines, to be compared like rules. Read only: headings, code blocks and comments left out.
const INSTRUCTIONS = ['CLAUDE.md', '.claude/CLAUDE.md', 'CLAUDE.local.md'];
function instructionLines(root) {
  return INSTRUCTIONS.flatMap((file) => {
    let content;
    try {
      content = fs.readFileSync(path.join(root, file), 'utf8');
    } catch {
      return [];
    }
    // Blanked, not cut, so line numbers stay true.
    const prose = content.replace(/```[\s\S]*?```|<!--[\s\S]*?-->/g, (block) => block.replace(/[^\n]/g, ''));
    return prose
      .split('\n')
      .map((line, i) => ({ id: `${file}:${i + 1}`, text: line.trim().replace(/^([-*+]|\d+\.)\s+/, '') }))
      .filter((line) => line.text && !line.text.startsWith('#'));
  });
}

// Project-wide rules load in every session. Empty string while within the limits.
function totals(all) {
  const wide = all.filter(isWide);
  const chars = wide.reduce((sum, rule) => sum + rule.text.length, 0);
  if (wide.length <= MAX_WIDE_RULES && chars <= MAX_WIDE_CHARS) return '';
  return `dolph-mem: ${wide.length} project-wide rules, ${chars} characters (limits ${MAX_WIDE_RULES} and ${MAX_WIDE_CHARS}). They load every session.`;
}

function sizeNote(all) {
  const over = totals(all);
  return over && `${over} Suggest /dolph-mem:tidy to the user.`;
}

module.exports = { words, related, pairs, instructionLines, totals, sizeNote, MAX_TEXT, MAX_WIDE_RULES, MAX_WIDE_CHARS };
