'use strict';
// Saves one rule from `field: value` lines on stdin. Unlike the hooks, it fails loudly so Claude sees a failed save.
const fs = require('fs');
const path = require('path');
const rules = require('./lib/rules');
const retirement = require('./lib/retire');
const enforcement = require('./lib/enforce');
const hygiene = require('./lib/hygiene');
const { projectRoot } = require('./lib/project');
const { git } = require('./lib/git');
const { parseFields } = require('./lib/fields');
const { redactor } = require('./lib/redact');

// The project's git user.name. The global name doesn't count outside a repo.
function gitName(root) {
  try {
    git(root, 'rev-parse', '--git-dir');
    return git(root, 'config', 'user.name').trim();
  } catch {
    return '';
  }
}

const filled = (value) => typeof value === 'string' && value.trim() !== '';

const SHOWN = 5;

// Never holds the new text: the rules listed are already on disk, the new one may hold a secret.
function refusal(found, own) {
  const lines = ['dolph-mem: not saved yet. These may be on the same topic. Judge each one:'];
  for (const r of found.slice(0, SHOWN)) lines.push(`- ${r.id}: ${r.text.replace(/\s+/g, ' ')}`);
  if (found.length > SHOWN) lines.push(`- ...and ${found.length - SHOWN} more related rules`);
  for (const l of own.slice(0, SHOWN)) lines.push(`- ${l.id}: ${l.text}`);
  if (own.length > SHOWN) lines.push(`- ...and ${own.length - SHOWN} more related CLAUDE.md lines`);
  if (own.length) {
    lines.push(
      'A CLAUDE.md line that says the same or the opposite must not stay beside the new rule: remove it with Edit',
      '(the user approves the edit). If it says the opposite and the user did not say they are changing it, ask first.',
    );
  }
  lines.push(
    'Then run the save again with one of:',
    '- id: <id>          the same rule, updated',
    '- replaces: <id>    the new rule replaces it (duplicate or contradiction), repeat for each',
    '- distinct: yes     everything still listed is about something else',
  );
  return lines.join('\n');
}

function run() {
  const keys = ['text', 'why', 'said_by', 'said_at', 'until', 'id', 'paths', 'match', 'forbid', 'enforce', 'replaces', 'distinct'];
  const fields = parseFields(fs.readFileSync(0, 'utf8'), keys, ['paths', 'replaces']);
  const { text, why, paths, match, forbid, enforce, until, id, said_by, said_at, distinct } = fields;
  const replaces = [...new Set(fields.replaces)];
  if (!filled(text)) throw new Error('text is required');
  if (!filled(why)) throw new Error('why is required');
  if (paths && !paths.every(filled)) throw new Error('paths needs a glob');

  if (distinct !== undefined && distinct !== 'yes') throw new Error('distinct is "yes" or left out');

  // Before the related-rule check, so a long rule is told the limit at once.
  if (text.length > rules.MAX_TEXT) throw new Error(`text is over ${rules.MAX_TEXT} characters, write a shorter rule`);

  const root = projectRoot();
  const all = rules.list(root);
  for (const old of replaces) {
    if (old === id) throw new Error('replaces and id name the same rule, give only id to update it');
    if (!all.some((r) => r.id === old)) throw new Error(`replaces: no rule with id ${JSON.stringify(old)}`);
  }
  if (distinct !== 'yes') {
    const found = hygiene.related(all, text, [id, ...replaces]);
    const own = hygiene.related(hygiene.instructionLines(root), text);
    // CLAUDE.md is not a stored file, so its lines are masked before they are printed.
    if (found.length || own.length) throw new Error(redactor(root)(refusal(found, own)));
  }
  const saved = rules.save(root, {
    id,
    text,
    why,
    paths,
    match,
    forbid,
    // An update that says nothing about enforce must not lift a block.
    enforce: filled(enforce) ? enforce : all.find((r) => r.id === id)?.enforce,
    until,
    said_by: filled(said_by) ? said_by : gitName(root) || 'user',
    said_at: filled(said_at) ? said_at : new Date().toISOString().slice(0, 10),
  });
  if (enforce === 'remind') enforcement.reset(root, saved); // the user lifted the block: start counting again
  for (const old of replaces) {
    try {
      retirement.retire(root, old, `replaced by ${saved}`);
    } catch (err) {
      throw new Error(`saved ${saved}, but could not retire ${old} (use the retire skill): ${err.message}`);
    }
  }
  const file = path.posix.join(match === undefined ? rules.DIRS.native : rules.DIRS.plugin, `${saved}.md`);
  process.stdout.write(`saved ${saved} ${file}${replaces.length ? `; retired ${replaces.join(', ')}` : ''}\n`);
}

try {
  run();
} catch (err) {
  process.stderr.write(`${err.message}\n`);
  process.exitCode = 1;
}
