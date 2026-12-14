'use strict';
// When a rule stops applying. Only a met checkable `until` retires on its own; anything less sure is proposed.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const rules = require('./rules');
const state = require('./state');
const { git } = require('./git');
const { globRegExp } = require('./recall');
const { redactor } = require('./redact');
const { safeWrite, safeRemove } = require('./write');

const CAP = 5;
const WALK_CAP = 20000;

const today = () => new Date().toISOString().slice(0, 10);

function walk(root, cap) {
  const files = [];
  const folders = [''];
  let complete = true;
  let entries = 0;
  while (folders.length) {
    const folder = folders.pop();
    let found;
    try {
      found = fs.readdirSync(path.join(root, folder), { withFileTypes: true });
    } catch {
      complete = false;
      continue;
    }
    for (const entry of found) {
      if (++entries > cap) return { files, complete: false, walked: true };
      const rel = folder ? `${folder}/${entry.name}` : entry.name;
      if (!entry.isDirectory()) files.push(rel);
      else if (!entry.name.startsWith('.') && entry.name !== 'node_modules') folders.push(rel);
    }
  }
  return { files, complete, walked: true };
}

// Project files, ignored ones left out. `complete: false` means nothing may be called missing.
// shortcut: files inside a submodule are not listed; recurse into them if rules ever point there.
function listFiles(root, cap = WALK_CAP) {
  try {
    const ls = (...args) => git(root, 'ls-files', '-z', ...args).split('\0').filter(Boolean);
    const deleted = new Set(ls('--deleted')); // still in the index, gone from disk
    const files = ls('--cached', '--others', '--exclude-standard').filter((f) => !deleted.has(f));
    // Empty can mean an outer repository that ignores this whole project.
    if (files.length) return { files, complete: true };
  } catch (err) {
    if (err.status !== 128 && err.code !== 'ENOENT') return { files: [], complete: false }; // 128: not a repository
  }
  return walk(root, cap);
}

// Whether a file, or a folder holding it, matches: `src/old` and `src/old/**` both find `src/old/a.js`.
function hits(glob, files) {
  const pattern = globRegExp(glob.replace(/^\.\//, '').replace(/\/+$/, ''));
  return files.some((file) => {
    const parts = file.split('/');
    return parts.some((_, i) => pattern.test(parts.slice(0, i + 1).join('/')));
  });
}

// The walk skips dot folders and node_modules, so it can't say those are empty.
const canMiss = (list, glob) => list.complete && !(list.walked && /(^|\/)(\.(?!\/)|node_modules)/.test(glob));

// Whether the branch's reflog shows `tip` was made on it.
// shortcut: the reflog is local, and a rebased tip is not counted; store the tip at save time if that matters.
const workedOn = (root, name, tip) =>
  git(root, 'log', '-g', '--format=%H %gs', `refs/heads/${name}`, '--')
    .split('\n')
    .some((entry) => entry.startsWith(`${tip} `) && /^\S+ (commit|cherry-pick|revert)\b|Merge made by/.test(entry));

// 'met', 'unmet', 'unknown' (can't check) or 'not-found' (no such branch).
function merged(root, branch) {
  const ask = (...args) => {
    try {
      return git(root, ...args).trim() || true;
    } catch (err) {
      if (err.status === 1) return false;
      throw err;
    }
  };
  try {
    git(root, 'rev-parse', '--git-dir');
    const origin = ask('symbolic-ref', '--quiet', 'refs/remotes/origin/HEAD');
    const short = (ref) => ref.replace(/^refs\/(remotes\/origin|heads)\//, '');
    const has = (ref) => ask('rev-parse', '--verify', '--quiet', ref);
    // The local trunk as well as origin's: a merge not pushed yet counts.
    const trunk = (origin ? [short(origin)] : ['main', 'master']).find((b) => has(`refs/heads/${b}`));
    const bases = [origin, trunk && `refs/heads/${trunk}`].filter(Boolean);
    if (!bases.length) bases.push('HEAD');
    const name = branch.replace(/^origin\//, '');
    if (bases.some((base) => short(base) === name)) return 'not-found'; // merged into itself means nothing
    const tip =
      ask('rev-parse', '--verify', '--quiet', `refs/heads/${name}^{commit}`) ||
      ask('rev-parse', '--verify', '--quiet', `refs/remotes/origin/${name}^{commit}`);
    if (!tip) return 'not-found';
    const into = (base) => {
      if (!ask('merge-base', '--is-ancestor', tip, base)) return false;
      // Off the first-parent line: a merge commit brought it in.
      if (!git(root, 'rev-list', '--first-parent', base).split('\n').includes(tip)) return true;
      // On it: fast-forwarded, or a branch with no commits of its own. HEAD may be the branch itself.
      return base !== 'HEAD' && has(`refs/heads/${name}`) && workedOn(root, name, tip);
    };
    return bases.some(into) ? 'met' : 'unmet';
  } catch {
    return 'unknown';
  }
}

// `files` returns the file list, built only if a rule needs it.
function condition(root, until, files) {
  const { kind, value } = until;
  if (kind === 'date') return today() > value ? 'met' : 'unmet';
  if (kind === 'merged') return merged(root, value);
  const list = files();
  const literal = !/[*?{]/.test(value) && fs.existsSync(path.resolve(root, value)); // ignored files are not listed
  const found = literal || hits(value, list.files);
  if (kind === 'exists') return found ? 'met' : 'unmet';
  if (found) return 'unmet';
  return canMiss(list, value) ? 'met' : 'unknown';
}

// What the rule points at that is not there any more.
function stale(root, rule, files) {
  const reasons = [];
  if (rule.paths && rule.paths.length) {
    const list = files();
    if (rule.paths.every((glob) => canMiss(list, glob) && !hits(glob, list.files))) {
      reasons.push(`no file matches ${rule.paths.join(', ')}`);
    }
  }
  const until = rules.untilOf(rule.until);
  for (const [, token] of rule.text.matchAll(/`([^`\n]+)`/g)) {
    // Not paths: commands, URLs, routes (`/api`), packages (`@scope/name`), and the file an `exists:` waits for.
    if (!/^[\w.{}*-][\w@.\-/{}*]*$/.test(token) || (until?.kind === 'exists' && until.value === token)) continue;
    const extension = /\.[A-Za-z0-9]{1,6}$/.exec(token)?.[0];
    const bare = !token.includes('/');
    if (bare && !extension) continue;
    const glob = /[*{]/.test(token);
    if (!glob && fs.existsSync(path.resolve(root, token))) continue;
    const list = files();
    if (!canMiss(list, token)) continue;
    // A bare name can sit anywhere. `console.log` is no file unless the project has `.log` files.
    const names = bare ? list.files.map((f) => f.slice(f.lastIndexOf('/') + 1)) : list.files;
    if (bare && !glob && !names.some((n) => n.endsWith(extension))) continue;
    if (!hits(token, names)) reasons.push(`${token} does not exist`);
  }
  return reasons;
}

const hashOf = (rule) =>
  crypto.createHash('sha1').update(JSON.stringify([rule.text, rule.paths || [], rule.until || ''])).digest('hex').slice(0, 8);

// `id#hash` strings, not an id-keyed map: an id such as `api-key` would be redacted as a secret's name.
const keptKey = (rule) => `${rule.id}#${hashOf(rule)}`;

const keptList = (all) => (Array.isArray(all.kept) ? all.kept : []);

// Keeps only entries for rules that still exist. Writes only on a change.
function storeKept(root, live, added = []) {
  const all = state.read(root);
  const ids = new Set(live.map((r) => r.id));
  const replaced = new Set(added.map((key) => key.split('#')[0]));
  const kept = keptList(all).filter((key) => ids.has(key.split('#')[0]) && !replaced.has(key.split('#')[0]));
  kept.push(...added);
  if (kept.join() !== keptList(all).join()) state.write(root, { ...all, kept });
}

function find(root, id) {
  const rule = rules.list(root).find((r) => r.id === id);
  if (!rule) throw new Error(`dolph: no rule with id ${JSON.stringify(id)}`);
  return rule;
}

function move(root, rule, why) {
  const from = rules.fileFor(rule.dir, rule.id);
  // A hand-named file would stay behind and be retired again every session.
  if (!fs.existsSync(path.join(root, from))) throw new Error(`dolph: ${rule.id} is not in ${from}`);
  const clean = redactor(root);
  const out = { id: rule.id, text: clean(rule.text), paths: rule.paths && rule.paths.map(clean) };
  const all = { ...rule, retired_at: today(), retired_why: why };
  for (const [key, value] of Object.entries(all)) {
    if (!['id', 'text', 'paths', 'dir'].includes(key)) out[key] = clean(value);
  }
  const to = rules.fileFor(rules.RETIRED, rule.id);
  safeWrite(root, to, rules.serialize(out));
  safeRemove(root, from);
  return to;
}

const retire = (root, id, why) => move(root, find(root, id), why);

function keep(root, id) {
  storeKept(root, rules.list(root), [keptKey(find(root, id))]);
}

// Retires what is met and returns it, with the rules to ask the user about.
function sweep(root) {
  let list;
  const files = () => (list ||= listFiles(root));
  const retired = [];
  const proposals = [];
  const kept = new Set(keptList(state.read(root)));
  for (const rule of rules.list(root)) {
    try {
      const until = rules.untilOf(rule.until);
      const checkable = until && rules.usable(until);
      const result = checkable && condition(root, until, files);
      if (result === 'met') {
        move(root, rule, `${rule.until} (met)`);
        retired.push(rule);
        continue;
      }
      if (kept.has(keptKey(rule))) continue;
      const reasons = [];
      if (result === 'not-found') reasons.push(`branch ${until.value} not found, it may have been merged and deleted`);
      if (rule.until && !checkable) reasons.push(`is this met yet: ${rule.until}`);
      reasons.push(...stale(root, rule, files));
      if (reasons.length) proposals.push({ ...rule, reason: reasons.join('; ') });
    } catch {
      // one bad rule must not stop the others
    }
  }
  try {
    storeKept(root, rules.list(root));
  } catch {
    // tidying only
  }
  return { retired, proposals };
}

const line = (text) => text.replace(/\s+/g, ' ');

function report({ retired, proposals }) {
  const parts = [];
  if (retired.length) {
    parts.push(
      [
        'dolph-mem: retired (condition met). These rules no longer apply:',
        ...retired.map((r) => `- ${r.id} — ${line(r.text)} (until: ${r.until})`),
      ].join('\n'),
    );
  }
  if (proposals.length) {
    const lines = [
      'dolph-mem: these rules may no longer apply. Ask the user about each, then retire or keep it with the dolph-mem:retire skill:',
      ...proposals.slice(0, CAP).map((r) => `- ${r.id} — ${line(r.text)} — ${r.reason}`),
    ];
    if (proposals.length > CAP) lines.push(`also: ${proposals.slice(CAP).map((r) => r.id).join(', ')}`);
    parts.push(lines.join('\n'));
  }
  return parts.join('\n\n');
}

module.exports = { listFiles, merged, condition, stale, retire, keep, sweep, report };
