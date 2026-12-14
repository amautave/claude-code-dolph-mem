'use strict';
// Which rules apply to a file, prompt or command, and which each context (main or subagent) has already been shown.
const path = require('path');
const crypto = require('crypto');
const state = require('./state');
const { matcher } = require('./rules');

const CAP = 5;
// Opens the deny reason of a held call, so the failure log can tell a hold from a failure.
const HELD = 'dolph-mem: held once';
// Same for the deny of a blocked action.
const BLOCKED = 'dolph-mem: blocked';
const SESSIONS = 20;

// `**`, `*`, `?` and `{a,b}`; everything else is literal.
const globSource = (glob) =>
  glob.replace(/\*\*\/|\*\*|\*|\?|\{([^{}]*)\}|[.+^$()|[\]\\{}]/g, (token, choices) => {
    if (token === '**/') return '(?:.*/)?';
    if (token === '**') return '.*';
    if (token === '*') return '[^/]*';
    if (token === '?') return '[^/]';
    if (choices !== undefined) return `(?:${choices.split(',').map(globSource).join('|')})`;
    return `\\${token}`;
  });

const globRegExp = (glob) => new RegExp(`^${globSource(glob)}$`);

// The path from the project root with `/`, or null for a file outside it.
function inProject(root, file) {
  if (typeof file !== 'string') return null;
  const rel = path.relative(root, path.resolve(root, file)).split(path.sep).join('/');
  return rel === '..' || rel.startsWith('../') || path.isAbsolute(rel) ? null : rel;
}

function forFile(rules, root, file) {
  const rel = inProject(root, file);
  if (rel === null) return [];
  return rules.filter((r) => r.paths && r.paths.some((glob) => globRegExp(glob).test(rel)));
}

function forText(rules, kind, text) {
  if (typeof text !== 'string') return [];
  return rules.filter((r) => {
    const match = matcher(r.match);
    return match !== null && match.kind === kind && match.pattern.test(text);
  });
}

const isWide = (rule) => !(rule.paths && rule.paths.length) && rule.match === undefined;

// The text's hash makes an edited rule count as new.
const keyOf = (rule) => `${rule.id}#${crypto.createHash('sha1').update(rule.text).digest('hex').slice(0, 8)}`;

const shown = (root, session) => {
  const keys = session && state.read(root).seen?.[session];
  return Array.isArray(keys) ? keys : [];
};

function unseen(root, session, rules) {
  const keys = new Set(shown(root, session));
  return rules.filter((r) => !keys.has(keyOf(r)));
}

// One entry per context: a subagent shares the session id but not what the main conversation has read.
const contextOf = ({ session_id: session, agent_id: agent }) => session && (agent ? `${session}/${agent}` : session);
const sessionOf = (key) => key.split('/')[0];

// True only if the keys can be read back. A hold that isn't remembered would repeat forever.
function store(root, session, keys) {
  try {
    const all = state.read(root);
    const seen = { ...all.seen };
    delete seen[session]; // re-adding keeps the newest entry last
    seen[session] = keys;
    const newest = new Set([...new Set(Object.keys(seen).reverse().map(sessionOf))].slice(0, SESSIONS));
    for (const key of Object.keys(seen)) if (!newest.has(sessionOf(key))) delete seen[key];
    state.write(root, { ...all, seen });
    const stored = new Set(shown(root, session));
    return keys.every((key) => stored.has(key));
  } catch {
    return false;
  }
}

const add = (root, session, rules) => store(root, session, [...shown(root, session), ...rules.map(keyOf)]);

// Writes only on a change, so a project with nothing to track gets no .dolph/.
function reset(root, session, rules) {
  const keys = rules.map(keyOf);
  if (keys.join() !== shown(root, session).join()) store(root, session, keys);
}

// Never `id: text`: an id such as `use-token` would make the redactor mask the text as a secret's value.
function format(header, rules) {
  const lines = [header];
  for (const r of rules.slice(0, CAP)) lines.push(`- ${r.id} — ${r.text}${r.why ? ` (why: ${r.why})` : ''}`);
  const rest = rules.slice(CAP);
  for (const dir of new Set(rest.map((r) => r.dir))) {
    lines.push(`also: ${rest.filter((r) => r.dir === dir).map((r) => r.id).join(', ')} (in ${dir}/)`);
  }
  return lines.join('\n');
}

// SubagentStart does not get the task, so what the task matched waits here between the two hooks.
function queue(root, session, launch) {
  const all = state.read(root);
  const queued = { ...all.queued };
  const list = [...(queued[session] || []), launch].slice(-SESSIONS);
  delete queued[session]; // re-adding keeps the newest entry last
  queued[session] = list;
  for (const key of Object.keys(queued).slice(0, -SESSIONS)) delete queued[key];
  state.write(root, { ...all, queued });
}

// Removes and returns the oldest queued launch that fits, or nothing.
function take(root, session, fits) {
  const all = state.read(root);
  const list = all.queued?.[session];
  const index = Array.isArray(list) ? list.findIndex(fits) : -1;
  if (index < 0) return;
  const [launch] = list.splice(index, 1);
  if (!list.length) delete all.queued[session];
  state.write(root, all);
  return launch;
}

module.exports = {
  HELD, BLOCKED, globRegExp, inProject, forFile, forText, isWide, keyOf, contextOf, sessionOf, unseen, add, reset, queue, take, format,
};
