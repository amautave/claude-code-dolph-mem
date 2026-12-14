'use strict';
// Re-redacts what the plugin owns: a secret can arrive by a route the write path never saw.
const fs = require('fs');
const path = require('path');
const rules = require('./rules');
const claudemd = require('./claudemd');
const { redactor } = require('./redact');
const { safeWrite, safeRemove } = require('./write');

const STATE = path.join('.dolph', 'state.json');

// The rule with every string cleaned, and whether that changed anything.
function cleanRule(clean, rule) {
  const out = { ...rule, text: clean(rule.text), paths: rule.paths && rule.paths.map(clean) };
  for (const key of rules.FIELDS) if (typeof rule[key] === 'string') out[key] = clean(rule[key]);
  return { out, dirty: JSON.stringify(out) !== JSON.stringify(rule) };
}

function ruleFile(root, clean, dir, name) {
  let rel = path.join(dir, name);
  const content = fs.readFileSync(path.join(root, rel), 'utf8');
  let rule;
  try {
    rule = rules.parse(content);
  } catch {
    // hand-written: cleaned as plain text
  }
  const renamed = clean(rel) !== rel || Boolean(rule && clean(rule.id) !== rule.id);
  const { out, dirty } = rule ? cleanRule(clean, rule) : {};
  if (!renamed && !dirty && clean(content) === content) return 0;
  if (renamed) {
    const id = rules.freshId(root, clean(rule ? rule.text : content));
    if (out) out.id = id;
    rel = rules.fileFor(dir, id);
  }
  const next = clean(out ? rules.serialize(out) : content);
  if (!renamed && next === content) return 0;
  safeWrite(root, rel, next);
  if (renamed) safeRemove(root, path.join(dir, name));
  return 1;
}

function stateFile(root, clean) {
  const content = fs.readFileSync(path.join(root, STATE), 'utf8');
  let changed = false;
  const json = JSON.stringify(
    JSON.parse(content),
    (key, value) => {
      if (typeof value !== 'string') return value;
      const out = clean(value);
      changed ||= out !== value;
      return out;
    },
    2,
  );
  if (!changed && clean(content) === content) return 0;
  const next = clean(`${json}\n`);
  if (next === content) return 0;
  safeWrite(root, STATE, next);
  return 1;
}

// Only the plugin's block. The user's own lines are never read for secrets or changed.
function block(root, clean) {
  const lines = claudemd.readBlock(root);
  const next = lines.map(clean);
  if (next.every((line, i) => line === lines[i])) return 0;
  claudemd.writeBlock(root, next);
  return 1;
}

// How many files were rewritten. Throws, having touched nothing, if a .env can't be read.
function sweep(root) {
  const clean = redactor(root);
  let count = 0;
  const attempt = (one) => {
    try {
      count += one();
    } catch {
      // missing or broken: it must not stop the others
    }
  };
  for (const dir of [...Object.values(rules.DIRS), rules.RETIRED]) {
    let names = [];
    try {
      names = fs.readdirSync(path.join(root, dir));
    } catch {
      // no such folder yet
    }
    for (const name of names.filter((n) => n.endsWith('.md'))) attempt(() => ruleFile(root, clean, dir, name));
  }
  attempt(() => stateFile(root, clean));
  attempt(() => block(root, clean));
  return count;
}

module.exports = { sweep };
