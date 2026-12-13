'use strict';
// One rule per file. We only parse the frontmatter shape we write.
const fs = require('fs');
const path = require('path');
const { redactor } = require('./redact');
const { safeWrite, safeRemove } = require('./write');

const DIR = path.join('.claude', 'rules', 'dolph');
const FIELDS = ['said_by', 'said_at', 'why', 'until', 'match', 'enforce'];
const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;

const fileFor = (id) => {
  if (!ID.test(id)) throw new Error(`dolph: bad rule id ${JSON.stringify(id)}`);
  return path.join(DIR, `${id}.md`);
};

const slug = (text) =>
  text.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 48).replace(/^-+|-+$/g, '') || 'rule';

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
  // Redact field by field first: before the id is derived, and before quoting hides a value.
  const clean = redactor(root);
  const out = { text: clean(rule.text), paths: rule.paths && rule.paths.map(clean) };
  for (const key of FIELDS) if (rule[key] !== undefined) out[key] = clean(rule[key]);
  out.enforce = out.enforce || 'remind';
  if (!['remind', 'block'].includes(out.enforce)) throw new Error('dolph: enforce is remind or block');

  out.id = rule.id;
  if (!out.id) {
    const base = slug(out.text);
    out.id = base;
    for (let n = 2; fs.existsSync(path.join(root, fileFor(out.id))); n++) out.id = `${base}-${n}`;
  }
  safeWrite(root, fileFor(out.id), serialize(out));
  return out.id;
}

function list(root) {
  let names;
  try {
    names = fs.readdirSync(path.join(root, DIR));
  } catch {
    return [];
  }
  const rules = [];
  for (const name of names.filter((n) => n.endsWith('.md')).sort()) {
    try {
      rules.push(parse(fs.readFileSync(path.join(root, DIR, name), 'utf8')));
    } catch {
      // a broken file must not hide the other rules
    }
  }
  return rules;
}

const remove = (root, id) => safeRemove(root, fileFor(id));

module.exports = { save, list, remove, parse, serialize };
