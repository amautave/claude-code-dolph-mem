'use strict';
// Retires or keeps one rule, from `field: value` lines on stdin. Fails loudly so Claude sees a failed call.
const fs = require('fs');
const retirement = require('./lib/retire');
const { projectRoot } = require('./lib/project');
const { parseFields } = require('./lib/fields');

function run() {
  const fields = parseFields(fs.readFileSync(0, 'utf8'), ['retire', 'keep', 'why']);
  const { retire, keep, why } = fields;
  if (('retire' in fields) === ('keep' in fields)) throw new Error('give exactly one of retire: <id> or keep: <id>');
  if (!why) throw new Error('why is required');
  const root = projectRoot();
  if (retire !== undefined) {
    process.stdout.write(`retired ${retire} ${retirement.retire(root, retire, why).split('\\').join('/')}\n`);
  } else {
    retirement.keep(root, keep);
    process.stdout.write(`kept ${keep}\n`);
  }
}

try {
  run();
} catch (err) {
  process.stderr.write(`${err.message}\n`);
  process.exitCode = 1;
}
