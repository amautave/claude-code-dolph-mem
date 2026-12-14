'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const rules = require('../scripts/lib/rules');
const state = require('../scripts/lib/state');
const retire = require('../scripts/lib/retire');
const { project, read, exists, fake } = require('./helpers');

const git = (root, ...args) =>
  execFileSync('git', ['-C', root, '-c', 'user.name=Ana', '-c', 'user.email=ana', '-c', 'commit.gpgsign=false', ...args], { stdio: 'pipe' });
const commit = (root, name) => {
  fs.writeFileSync(path.join(root, name), name);
  git(root, 'add', name);
  git(root, 'commit', '-qm', name);
};
function repo(t) {
  const root = project(t);
  git(root, 'init', '-q', '-b', 'main');
  commit(root, 'a');
  return root;
}
const branchWithWork = (root, name) => {
  git(root, 'checkout', '-qb', name);
  commit(root, name);
  git(root, 'checkout', '-q', 'main');
};

test('merged: a merge commit counts; so does a fast-forward; a new or unmerged branch does not', (t) => {
  const root = repo(t);
  git(root, 'branch', 'fresh');
  assert.strictEqual(retire.merged(root, 'fresh'), 'unmet');
  branchWithWork(root, 'redesign');
  assert.strictEqual(retire.merged(root, 'redesign'), 'unmet');
  commit(root, 'b');
  git(root, 'merge', '--no-ff', '-qm', 'merge', 'redesign');
  assert.strictEqual(retire.merged(root, 'redesign'), 'met');
  branchWithWork(root, 'quick');
  git(root, 'merge', '--ff-only', '-q', 'quick');
  assert.strictEqual(retire.merged(root, 'quick'), 'met');
  assert.strictEqual(retire.merged(root, 'gone-branch'), 'not-found');
  assert.strictEqual(retire.merged(root, 'main'), 'not-found');
});

test('merged: unknown without git', (t) => {
  assert.strictEqual(retire.merged(project(t), 'redesign'), 'unknown');
});

test('the file list drops ignored and deleted files; a capped walk is incomplete', (t) => {
  const root = repo(t);
  fs.writeFileSync(path.join(root, '.gitignore'), 'skip\n');
  fs.writeFileSync(path.join(root, 'skip'), '');
  fs.rmSync(path.join(root, 'a'));
  assert.deepStrictEqual(retire.listFiles(root), { files: ['.gitignore'], complete: true });

  const plain = project(t, { 'src/a.js': '', 'src/b.js': '', 'node_modules/x.js': '' });
  assert.deepStrictEqual(retire.listFiles(plain).files.sort(), ['src/a.js', 'src/b.js']);
  const capped = retire.listFiles(plain, 1);
  assert.strictEqual(capped.complete, false);
  assert.strictEqual(retire.condition(plain, { kind: 'gone', value: 'nope/**' }, () => capped), 'unknown');
  assert.deepStrictEqual(retire.stale(plain, { paths: ['nope/**'], text: 'x' }, () => capped), []);
});

test('gone and exists look at files and folders', (t) => {
  const root = project(t, { 'src/old/a.js': '' });
  const files = () => retire.listFiles(root);
  const is = (kind, value) => retire.condition(root, { kind, value }, files);
  for (const glob of ['src/old/**', 'src/old', 'src/old/', 'src/**/*.js']) {
    assert.deepStrictEqual([is('gone', glob), is('exists', glob)], ['unmet', 'met'], glob);
  }
  assert.deepStrictEqual([is('gone', 'src/new/**'), is('exists', 'src/new/**')], ['met', 'unmet']);
  assert.strictEqual(is('gone', '.github/**'), 'unknown'); // the walk never looks there
});

test('stale: emptied folder and missing references, but not commands or URLs', (t) => {
  const root = project(t, { 'src/cart/new.js': '', 'lib/util.js': '' });
  const why = (rule) => retire.stale(root, { text: 'x', ...rule }, () => retire.listFiles(root));
  assert.deepStrictEqual(why({ paths: ['src/legacy/**'] }), ['no file matches src/legacy/**']);
  assert.deepStrictEqual(why({ paths: ['src/legacy/**', 'lib/**'] }), []);
  assert.deepStrictEqual(why({ text: 'Keep `src/cart/total.js` pure, see `old.js`.' }), [
    'src/cart/total.js does not exist',
    'old.js does not exist',
  ]);
  const fine = '`npm test` `run()` `https://x.dev/a.md` `console.log` `@scope/pkg` `/api/users` `util.js` `src/cart/` `src/**` `*.js`';
  assert.deepStrictEqual(why({ text: fine }), []);
  assert.deepStrictEqual(why({ text: 'Wait for `v2/index.js`.', until: 'exists: v2/index.js' }), []);
});

test('retire moves the rule with every field, redacted', (t) => {
  const root = project(t);
  const id = rules.save(root, { text: 'Frozen.', why: 'redesign', said_by: 'Ana', said_at: '2026-12-01', paths: ['src/**'] });
  const [before] = rules.list(root);
  assert.strictEqual(retire.retire(root, id, `done, ${fake.github}`), path.join('.claude/dolph/retired', `${id}.md`));
  assert.ok(!exists(root, `.claude/rules/dolph/${id}.md`));
  const { dir, ...fields } = before;
  assert.deepStrictEqual(rules.parse(read(root, `.claude/dolph/retired/${id}.md`)), {
    ...fields,
    retired_at: new Date().toISOString().slice(0, 10),
    retired_why: 'done, [redacted]',
  });
  assert.throws(() => retire.retire(root, id, 'again'), /no rule/);
});

test('a kept rule is skipped until it changes, but a met until still retires it', (t) => {
  const root = project(t);
  // The id holds "token": the stored entry must survive redaction.
  const id = rules.save(root, { text: 'Rotate the token.', paths: ['src/**'], until: 'the client signs off' });
  const proposed = () => retire.sweep(root).proposals.map((r) => r.id);
  assert.deepStrictEqual(proposed(), [id]);
  retire.keep(root, id);
  assert.match(state.read(root).kept[0], new RegExp(`^${id}#[0-9a-f]{8}$`));
  assert.deepStrictEqual(proposed(), []);
  rules.save(root, { id, text: 'Rotate the token.', paths: ['lib/**'], until: 'the client signs off' });
  assert.deepStrictEqual(proposed(), [id]);

  rules.save(root, { id, text: 'Rotate the token.', until: 'date: 2000-01-01' });
  retire.keep(root, id);
  assert.deepStrictEqual(retire.sweep(root).retired.map((r) => r.id), [id]);
  assert.deepStrictEqual(state.read(root).kept, []);
});

test('a hand-named rule file is not retired over and over', (t) => {
  const root = project(t, { '.claude/rules/dolph/mine.md': '---\ndolph:\n  id: other\n  until: "date: 2000-01-01"\n---\nx\n' });
  assert.deepStrictEqual(retire.sweep(root), { retired: [], proposals: [] });
  assert.ok(!exists(root, '.claude/dolph'));
});

test('merged: a merge into the local trunk counts before it is pushed', (t) => {
  const root = project(t);
  const run = (...args) => require('child_process').execFileSync('git', ['-C', root, '-c', 'user.name=a', '-c', 'user.email=a@b', ...args]);
  run('init', '-q', '-b', 'main');
  run('commit', '-q', '--allow-empty', '-m', 'init');
  run('update-ref', 'refs/remotes/origin/main', 'HEAD');
  run('symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/main');
  run('checkout', '-q', '-b', 'redesign');
  run('commit', '-q', '--allow-empty', '-m', 'work');
  run('checkout', '-q', 'main');
  assert.strictEqual(retire.merged(root, 'redesign'), 'unmet');
  run('merge', '-q', '--no-ff', '-m', 'merge', 'redesign');
  assert.strictEqual(retire.merged(root, 'redesign'), 'met');
});
