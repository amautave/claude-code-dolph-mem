'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { projectRoot } = require('../scripts/lib/project');

test('CLAUDE_PROJECT_DIR wins, then input cwd, then process cwd', (t) => {
  const saved = process.env.CLAUDE_PROJECT_DIR;
  t.after(() => {
    if (saved === undefined) delete process.env.CLAUDE_PROJECT_DIR;
    else process.env.CLAUDE_PROJECT_DIR = saved;
  });
  process.env.CLAUDE_PROJECT_DIR = '/from/env';
  assert.strictEqual(projectRoot({ cwd: '/from/input' }), '/from/env');
  delete process.env.CLAUDE_PROJECT_DIR;
  assert.strictEqual(projectRoot({ cwd: '/from/input' }), '/from/input');
  assert.strictEqual(projectRoot(), process.cwd());
});
