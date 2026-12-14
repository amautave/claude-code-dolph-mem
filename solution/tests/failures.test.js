'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const failures = require('../scripts/lib/failures');
const { HELD } = require('../scripts/lib/recall');
const { project, read, exists, fake } = require('./helpers');

const log = (root, command, context = 's1', error = 'Exit code 1') => failures.log(root, context, command, error);
const pass = (root, command, context = 's1') => failures.succeed(root, context, command);
const entries = (root) => JSON.parse(read(root, '.dolph/state.json')).failures;
const script = path.join(__dirname, '..', 'scripts', 'remember.js');
const own = `node "${script}" <<'DOLPH'\ntext: run npm test\nwhy: x\nDOLPH`;

test('normal answers, own scripts and held calls are skipped', () => {
  for (const command of ['grep -r x src', '[ -f a ]', 'sudo which node', 'command -v pnpm', 'cd web && grep x a', 'git diff --quiet', own]) {
    assert.ok(failures.skip(command), command);
  }
  assert.ok(failures.skip('git push', `${HELD}. Project rules apply`));
  assert.ok(!failures.skip('npm test'));
});

test('words leave out flags, prefixes and the folder of a cd', () => {
  assert.deepStrictEqual(failures.words('FOO=1 sudo npm test --watch'), ['npm', 'test']);
  assert.deepStrictEqual(failures.words('cd /work/app && npm test'), ['npm', 'test']);
});

test('the log keeps the newest 50', (t) => {
  const root = project(t);
  for (let n = 1; n <= 51; n++) log(root, `make step${n}`);
  assert.strictEqual(entries(root).length, 50);
  assert.strictEqual(entries(root)[0].command, 'make step2');
});

test('secrets are redacted, also where the cut falls inside one', (t) => {
  const root = project(t, { '.env': 'DB_PASS=hunter2secret\n' });
  log(root, `git push https://x ${fake.github}`, 's1', 'bad password hunter2secret');
  log(root, `echo${'a'.repeat(1)} run`, 's1', `${'x'.repeat(294)}hunter2secret`);
  const json = read(root, '.dolph/state.json');
  assert.match(entries(root)[0].command, /\[redacted\]/);
  assert.match(entries(root)[0].error, /\[redacted\]/);
  assert.ok(!json.includes(fake.github));
  assert.ok(!json.includes('hunter'));
});

test('a different tool or a missing step is a fix', (t) => {
  const root = project(t);
  log(root, 'npm test');
  pass(root, 'pnpm test');
  log(root, 'npm run e2e', 's2');
  pass(root, 'make db', 's2');
  pass(root, 'npm run e2e', 's2');
  const [first, second] = entries(root);
  assert.strictEqual(first.fix, 'pnpm test');
  assert.deepStrictEqual([second.fix, second.between], ['npm run e2e', ['make db']]);
});

test('a plain retry closes the failure for good', (t) => {
  const root = project(t);
  log(root, 'npm install');
  pass(root, 'npm install');
  pass(root, 'pnpm install');
  assert.deepStrictEqual([entries(root)[0].retried, entries(root)[0].fix], [true, undefined]);
  assert.strictEqual(failures.lesson(root, 's1', []), undefined);
});

test('unrelated, look-only, own and other-context commands fix nothing', (t) => {
  const root = project(t);
  log(root, 'npm test', 's1/agent');
  pass(root, 'pnpm test');
  log(root, 'npm test');
  for (const command of ['ls src', 'grep "npm|test" package.json | head', 'cat test.txt', own]) pass(root, command);
  assert.ok(entries(root).every((e) => !e.fix && !e.retried));
  pass(root, 'echo start && pnpm test');
  assert.strictEqual(entries(root)[1].fix, 'echo start && pnpm test');
});

test('a success with no open failure writes nothing', (t) => {
  const root = project(t);
  pass(root, 'npm test');
  assert.ok(!exists(root, '.dolph'));
});

test('the lesson is asked once and names the rule that covers the command', (t) => {
  const root = project(t);
  log(root, 'npm test', 's1/agent');
  pass(root, 'pnpm test', 's1/agent');
  const rule = { id: 'use-pnpm', text: 'Use pnpm.', match: 'bash: npm ' };
  const reason = failures.lesson(root, 's1', [rule]);
  for (const part of ['`npm test` failed', '`pnpm test` worked', 'dolph-mem:remember', 'use-pnpm', 'update']) {
    assert.ok(reason.includes(part), part);
  }
  assert.strictEqual(failures.lesson(root, 's1', [rule]), undefined);
});

test('at most 5 pairs are shown', (t) => {
  const root = project(t);
  for (let n = 1; n <= 7; n++) {
    log(root, `npm run job${n}`);
    pass(root, `pnpm run job${n}`);
  }
  assert.strictEqual(failures.lesson(root, 's1', []).match(/^- /gm).length, 5);
});

test('no block when the mark cannot be saved', (t) => {
  const root = project(t);
  log(root, 'npm test');
  pass(root, 'pnpm test');
  fs.chmodSync(path.join(root, '.dolph'), 0o500);
  try {
    assert.strictEqual(failures.lesson(root, 's1', []), undefined);
  } finally {
    fs.chmodSync(path.join(root, '.dolph'), 0o700); // before the project is removed
  }
});

test('a refused save and the tidy command are not failures', (t) => {
  const root = project(t);
  log(root, own);
  log(root, `node "${path.join(__dirname, '..', 'scripts', 'tidy.js')}"`);
  assert.ok(!exists(root, '.dolph/state.json'));
});

test('a blocked or held call is not a failure', () => {
  for (const error of ['dolph-mem: blocked. x', 'dolph-mem: held once. x']) assert.ok(failures.skip('npm test', error), error);
  assert.ok(!failures.skip('npm test', 'Exit code 1'));
});

const hiddenLine = (command, stdout) => failures.hidden(command, { stdout, stderr: '' });

test('a chain of reads and git reads are neither failures nor fixes', (t) => {
  const root = project(t);
  log(root, 'git ls-files && cat package.json && head src/*.js');
  assert.ok(!exists(root, '.dolph'));
  log(root, 'git push');
  pass(root, 'git branch -a && git log --oneline');
  assert.deepStrictEqual([entries(root)[0].fix, entries(root)[0].between], [undefined, ['git branch -a && git log --oneline']]);
  assert.ok(!failures.skip('git branch feature/x'));
});

test('no forbid for a command that still works, piped or not', (t) => {
  for (const tail of ['', ' 2>&1 | tail -50']) {
    const root = project(t);
    log(root, `pnpm test${tail}`);
    pass(root, `node scripts/db.js up && pnpm test${tail}`);
    assert.match(failures.lesson(root, 's1', []), /no `forbid` for `pnpm test`/);
  }
  const root = project(t);
  log(root, 'npm test');
  pass(root, 'pnpm test');
  assert.doesNotMatch(failures.lesson(root, 's1', []), /no `forbid` for/);
});

test('a shared pipe stage pairs nothing', (t) => {
  const root = project(t);
  log(root, 'node report.js | tail -5');
  pass(root, 'make build | tail -5');
  assert.strictEqual(entries(root)[0].fix, undefined);
});

test('a third failure is offered, then only after three more', (t) => {
  const root = project(t);
  const fail = (session) => log(root, 'make deploy', session, 'no key');
  fail('s1');
  fail('s2');
  assert.strictEqual(failures.lesson(root, 's2', []), undefined);
  fail('s3');
  assert.strictEqual(failures.lesson(root, 'other', []), undefined);
  assert.match(failures.lesson(root, 's3', []), /`make deploy` \(`no key`\)/);
  fail('s3');
  fail('s3');
  assert.strictEqual(failures.lesson(root, 's3', []), undefined);
  fail('s3');
  assert.match(failures.lesson(root, 's3', []), /make deploy/);
});

test('a success resets the count, in any context', (t) => {
  const root = project(t);
  log(root, 'make deploy');
  log(root, 'make deploy');
  pass(root, 'make deploy', 's2');
  log(root, 'make deploy');
  assert.strictEqual(failures.lesson(root, 's1', []), undefined);
});

test('a failure hidden by a pipe is told from healthy output', () => {
  assert.strictEqual(hiddenLine('pnpm test 2>&1 | tail -50', 'x\n ELIFECYCLE  Test failed.\ny'), ' ELIFECYCLE  Test failed.');
  assert.ok(hiddenLine('pytest | tee out.log', 'Traceback (most recent call last):'));
  assert.strictEqual(hiddenLine('cat build.log | tail -20', 'npm ERR! x'), undefined);
  assert.strictEqual(hiddenLine('node report.js | tail -5', '0 errors'), undefined);
  assert.strictEqual(hiddenLine('pnpm test', 'ELIFECYCLE'), undefined);
  assert.strictEqual(hiddenLine('pnpm test || tail x', 'ELIFECYCLE'), undefined);
});
