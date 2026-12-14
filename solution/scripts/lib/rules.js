'use strict';
// One rule per file. We only parse the frontmatter shape we write.
const fs = require('fs');
const path = require('path');
const { redactor } = require('./redact');
const { safeWrite, safeRemove } = require('./write');

// Claude Code loads `native` itself. It never reads `plugin`, so rules with a `match` show only when they match.
const DIRS = { native: '.claude/rules/dolph', plugin: '.claude/dolph/rules' };
// Retired rules. Nothing loads or lists this folder.
const RETIRED = '.claude/dolph/retired';
const FIELDS = ['said_by', 'said_at', 'why', 'until', 'match', 'forbid', 'enforce', 'retired_at', 'retired_why'];
const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const MAX_TEXT = 400;

const fileFor = (dir, id) => {
  if (!ID.test(id)) throw new Error(`dolph: bad rule id ${JSON.stringify(id)}`);
  return path.join(dir, `${id}.md`);
};

// `prompt: <regex>` or `bash: <regex>`. Null for anything we can't run.
function matcher(match) {
  const found = /^(prompt|bash):\s*(.+)$/.exec(match || '');
  if (!found) return null;
  try {
    return { kind: found[1], pattern: new RegExp(found[2], 'i') };
  } catch {
    return null;
  }
}

// `bash: <regex>` or `edit: <glob>`: the action that breaks the rule. Null for anything we can't check.
function forbidOf(forbid) {
  const edit = /^edit:\s*(\S.*)$/.exec(forbid || '');
  if (edit) return { kind: 'edit', glob: edit[1] };
  const found = matcher(forbid);
  return found && found.kind === 'bash' ? found : null;
}

// The checkable kinds of `until`. Null for free text, which Claude judges.
function untilOf(until) {
  const found = /^(date|merged|gone|exists):\s*(.*?)\s*$/.exec(until || '');
  return found && { kind: found[1], value: found[2] };
}

const realDate = (day) => {
  const date = new Date(`${day}T00:00:00Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(day) && !Number.isNaN(date.getTime()) && date.toISOString().startsWith(day);
};

const usable = ({ kind, value }) => (kind === 'date' ? realDate(value) : value !== '');

const slug = (text) =>
  text.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 48).replace(/^-+|-+$/g, '') || 'rule';

// A slug of the text that no rule, active or retired, has yet.
function freshId(root, text) {
  const base = slug(text);
  const taken = (id) => [...Object.values(DIRS), RETIRED].some((d) => fs.existsSync(path.join(root, fileFor(d, id))));
  let id = base;
  for (let n = 2; taken(id); n++) id = `${base}-${n}`;
  return id;
}

function serialize(rule) {
  const lines = ['---'];
  if (rule.paths && rule.paths.length) {
    lines.push('paths:', ...rule.paths.map((p) => `  - ${JSON.stringify(p)}`));
  }
  lines.push('dolph:', `  id: ${rule.id}`);
  for (const key of FIELDS) {
    if (rule[key] !== undefined) lines.push(`  ${key}: ${JSON.stringify(rule[key])}`);
  }
  lines.push('---', rule.text.trim(), '');
  return lines.join('\n');
}

const scalar = (raw) => (raw.startsWith('"') ? JSON.parse(raw) : raw);

function parse(content) {
  const found = /^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/.exec(content);
  if (!found) throw new Error('dolph: no frontmatter');
  const rule = { text: found[2].trim() };
  let section;
  for (const line of found[1].split(/\r?\n/)) {
    let m;
    if (!line.trim()) continue;
    if ((m = /^(paths|dolph):\s*$/.exec(line))) {
      section = m[1];
      if (section === 'paths') rule.paths = [];
    } else if (section === 'paths' && (m = /^\s+-\s+(.+?)\s*$/.exec(line))) {
      rule.paths.push(scalar(m[1]));
    } else if (section === 'dolph' && (m = /^\s+(\w+):\s*(.*?)\s*$/.exec(line))) {
      rule[m[1]] = scalar(m[2]);
    } else {
      throw new Error('dolph: unreadable frontmatter');
    }
  }
  if (!rule.id) throw new Error('dolph: rule without id');
  return rule;
}

// Without an id this is a new rule and gets a free one; with an id it replaces that rule.
function save(root, rule) {
  if (rule.text.trim().length > MAX_TEXT) {
    throw new Error(`dolph: the rule text is over ${MAX_TEXT} characters, write a shorter rule`);
  }
  // Redact field by field first: before the id is derived, and before quoting hides a value.
  const clean = redactor(root);
  const out = { text: clean(rule.text), paths: rule.paths && rule.paths.map(clean) };
  for (const key of FIELDS) if (rule[key] !== undefined) out[key] = clean(rule[key]);
  out.enforce = out.enforce || 'remind';
  if (!['remind', 'block'].includes(out.enforce)) throw new Error('dolph: enforce is remind or block');
  if (out.forbid !== undefined && !forbidOf(out.forbid)) throw new Error('dolph: forbid is "bash: <regex>" or "edit: <glob>"');
  if (out.enforce === 'block' && out.forbid === undefined) throw new Error('dolph: enforce block needs a forbid');
  const until = untilOf(out.until);
  if (until && !usable(until)) {
    throw new Error('dolph: until is "date: YYYY-MM-DD", "merged: <branch>", "gone: <glob>", "exists: <glob>" or free text');
  }

  if (out.match !== undefined) {
    if (out.paths && out.paths.length) throw new Error('dolph: choose paths or match, not both');
    if (!matcher(out.match)) throw new Error('dolph: match is "prompt: <regex>" or "bash: <regex>"');
  }
  const [dir, other] = out.match === undefined ? [DIRS.native, DIRS.plugin] : [DIRS.plugin, DIRS.native];

  out.id = rule.id || freshId(root, out.text);
  safeWrite(root, fileFor(dir, out.id), serialize(out));
  safeRemove(root, fileFor(other, out.id)); // an update can move a rule: it must not exist twice
  return out.id;
}

function listDir(root, dir) {
  let names;
  try {
    names = fs.readdirSync(path.join(root, dir));
  } catch {
    return [];
  }
  const rules = [];
  for (const name of names.filter((n) => n.endsWith('.md')).sort()) {
    try {
      rules.push({ ...parse(fs.readFileSync(path.join(root, dir, name), 'utf8')), dir });
    } catch {
      // a broken file must not hide the other rules
    }
  }
  return rules;
}

const list = (root) => Object.values(DIRS).flatMap((dir) => listDir(root, dir));

function remove(root, id) {
  for (const dir of Object.values(DIRS)) safeRemove(root, fileFor(dir, id));
}

module.exports = { save, list, remove, parse, serialize, matcher, forbidOf, untilOf, usable, fileFor, freshId, FIELDS, DIRS, RETIRED, MAX_TEXT };
