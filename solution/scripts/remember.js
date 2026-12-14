'use strict';
// Saves one rule from `field: value` lines on stdin. Unlike the hooks, it fails loudly so Claude sees a failed save.
const fs = require('fs');
const path = require('path');
const rules = require('./lib/rules');
const { projectRoot } = require('./lib/project');
const { git } = require('./lib/git');
const { parseFields } = require('./lib/fields');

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

function run() {
  const keys = ['text', 'why', 'said_by', 'said_at', 'until', 'id', 'paths', 'match'];
  const { text, why, paths, match, until, id, said_by, said_at } = parseFields(fs.readFileSync(0, 'utf8'), keys, 'paths');
  if (!filled(text)) throw new Error('text is required');
  if (!filled(why)) throw new Error('why is required');
  if (paths && !paths.every(filled)) throw new Error('paths needs a glob');

  const root = projectRoot();
  const saved = rules.save(root, {
    id,
    text,
    why,
    paths,
    match,
    until,
    said_by: filled(said_by) ? said_by : gitName(root) || 'user',
    said_at: filled(said_at) ? said_at : new Date().toISOString().slice(0, 10),
  });
  process.stdout.write(`saved ${saved} ${path.posix.join(match === undefined ? rules.DIRS.native : rules.DIRS.plugin, `${saved}.md`)}\n`);
}

try {
  run();
} catch (err) {
  process.stderr.write(`${err.message}\n`);
  process.exitCode = 1;
}
