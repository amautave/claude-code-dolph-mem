'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { project } = require('./helpers');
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

test('without CLAUDE_PROJECT_DIR the nearest git root wins, but not the home folder', (t) => {
  const saved = { dir: process.env.CLAUDE_PROJECT_DIR, home: process.env.HOME };
  t.after(() => {
    process.env.HOME = saved.home;
    if (saved.dir !== undefined) process.env.CLAUDE_PROJECT_DIR = saved.dir;
  });
  delete process.env.CLAUDE_PROJECT_DIR;
  const root = project(t, { '.git/HEAD': '', 'web/src/a.js': '', 'sub/.git': 'gitdir: x', 'sub/lib/b.js': '' });
  const at = (...dir) => projectRoot({ cwd: path.join(root, ...dir) });
  assert.strictEqual(at('web', 'src'), root);
  assert.strictEqual(at('sub', 'lib'), path.join(root, 'sub'));
  process.env.HOME = root;
  assert.strictEqual(at('web', 'src'), path.join(root, 'web', 'src'));
});
