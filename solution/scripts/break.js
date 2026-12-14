'use strict';
// Counts a break the user reported, from `id: <rule id>` on stdin. Fails loudly so Claude sees a failed call.
const fs = require('fs');
const rules = require('./lib/rules');
const enforce = require('./lib/enforce');
const { projectRoot } = require('./lib/project');
const { parseFields } = require('./lib/fields');

function run() {
  const { id } = parseFields(fs.readFileSync(0, 'utf8'), ['id']);
  const root = projectRoot();
  const rule = rules.list(root).find((r) => r.id === id);
  if (!rule) throw new Error(`no rule with id ${JSON.stringify(id)}`);
  const say = (text) => process.stdout.write(`dolph-mem: ${rule.id} ${text}\n`);
  const forbid = rules.forbidOf(rule.forbid);
  if (rule.enforce === 'block' && forbid) return say(`is already blocked: ${rule.forbid}.`);
  const { count, blocked } = enforce.count(root, rule);
  if (blocked) return say(`broken ${count} times, now blocked: ${rule.forbid}.`);
  if (count < enforce.BLOCK_AFTER) return say(`broken ${count} of ${enforce.BLOCK_AFTER}. Next time it is blocked.`);
  if (forbid) throw new Error(`${rule.id} broken ${count} times, but its file could not be written, so it is not blocked`);
  say(`broken ${count} times but has no forbid, so it cannot block. Ask the user what action breaks it and save it by id with forbid.`);
}

try {
  run();
} catch (err) {
  process.stderr.write(`${err.message}\n`);
  process.exitCode = 1;
}
