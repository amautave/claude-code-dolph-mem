'use strict';
// Prints what may need tidying. Only reads.
const rules = require('./lib/rules');
const hygiene = require('./lib/hygiene');
const { projectRoot } = require('./lib/project');
const { redactor } = require('./lib/redact');

const PAIRS = 10;
const line = (rule) => `${rule.id}: ${rule.text.replace(/\s+/g, ' ')}`;

function report(all, own, clean) {
  const parts = [];
  const pairs = hygiene.pairs(all);
  if (pairs.length) {
    const lines = ['dolph-mem: rules that may be on the same topic. Judge each pair:'];
    for (const { a, b } of pairs.slice(0, PAIRS)) lines.push(`- ${line(a)}`, `  ${line(b)}`);
    if (pairs.length > PAIRS) lines.push(`...and ${pairs.length - PAIRS} more pairs`);
    parts.push(lines.join('\n'));
  }
  const twice = all.flatMap((rule) => hygiene.related(own, rule.text).map((l) => [rule, l]));
  if (twice.length) {
    const lines = ['dolph-mem: rules and CLAUDE.md lines that may be on the same topic. Judge each pair:'];
    for (const [rule, l] of twice.slice(0, PAIRS)) lines.push(`- ${line(rule)}`, `  ${clean(line(l))}`);
    if (twice.length > PAIRS) lines.push(`...and ${twice.length - PAIRS} more pairs`);
    parts.push(lines.join('\n'));
  }
  const long = all.filter((r) => r.text.length > hygiene.MAX_TEXT);
  if (long.length) {
    parts.push(
      [`dolph-mem: rules over ${hygiene.MAX_TEXT} characters:`, ...long.map((r) => `- ${r.id} (${r.text.length}): ${r.text.replace(/\s+/g, ' ')}`)].join('\n'),
    );
  }
  const totals = hygiene.totals(all);
  if (totals) parts.push(totals);
  return parts.join('\n\n') || 'dolph-mem: rules are tidy.';
}

const root = projectRoot();
process.stdout.write(`${report(rules.list(root), hygiene.instructionLines(root), redactor(root))}\n`);
