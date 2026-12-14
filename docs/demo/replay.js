#!/usr/bin/env node
'use strict';
// Replays docs/story.md without Claude: builds the story's project in a temp folder and drives the plugin's
// hooks and commands with the story's inputs. No model call, no network.
// What Claude chose to do (which rules to save, how to word them) is scripted from a real ./try-plugin run.
//
//   node docs/demo/replay.js          replay, print Markdown, delete the temp folder
//   node docs/demo/replay.js --keep   leave the folder to look at

const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');

const SCRIPTS = path.join(__dirname, '..', '..', 'solution', 'scripts');
const PASSWORD = 'hunter2-demo'; // made up, only ever written to the temp .env
const TOKEN = 'gh' + 'p_' + 'a1B2'.repeat(9); // fake, assembled so no scanner flags this file
const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'tasklist-api-')));
const env = { ...process.env, CLAUDE_PROJECT_DIR: root };
delete env.DOLPH_DEBUG;

let out = '';
const say = (text = '') => {
  out += `${text}\n`;
  process.stdout.write(`${text}\n`);
};
// Inputs are echoed with the made-up secrets named, not shown.
const mask = (text) => text.split(PASSWORD).join('<the .env value>').split(TOKEN).join('<a token>');
const block = (lang, text) => say(`\n\`\`\`${lang}\n${text.trimEnd()}\n\`\`\``);
function check(ok, what) {
  if (!ok) throw new Error(`replay: expected ${what}`);
}

const file = (rel) => path.join(root, rel);
const read = (rel) => fs.readFileSync(file(rel), 'utf8');
const write = (rel, text) => {
  fs.mkdirSync(path.dirname(file(rel)), { recursive: true });
  fs.writeFileSync(file(rel), text);
};
const git = (...args) => execFileSync('git', ['-C', root, ...args], { stdio: 'pipe' });
const commit = (message) => {
  git('add', '-A');
  git('commit', '-q', '--allow-empty', '-m', message);
};

// What the plugin keeps, as path -> content.
function memory() {
  const found = new Map();
  for (const dir of ['.claude', '.dolph']) {
    if (!fs.existsSync(file(dir))) continue;
    for (const name of fs.readdirSync(file(dir), { recursive: true })) {
      const rel = `${dir}/${String(name).split(path.sep).join('/')}`;
      if (fs.statSync(file(rel)).isFile()) found.set(rel, read(rel));
    }
  }
  return found;
}

let shown = memory();
function changes() {
  const now = memory();
  say('\n### Files the plugin wrote or changed');
  for (const [rel, content] of [...now].sort()) {
    if (shown.get(rel) === content || rel === '.dolph/.gitignore') continue;
    if (rel === '.dolph/state.json') {
      const { seen, ...state } = JSON.parse(content); // which rules each session has seen: long, not interesting
      if (!Object.values(state).some((value) => Object.keys(value).length)) continue;
      say(`\n\`${rel}\` (local, \`seen\` left out)`);
      block('json', JSON.stringify(state, null, 2));
    } else {
      say(`\n\`${rel}\``);
      block('markdown', content);
    }
  }
  for (const rel of shown.keys()) if (!now.has(rel)) say(`\n\`${rel}\` is gone`);
  shown = now;
}

let session;
function hook(event, fields = {}) {
  const input = JSON.stringify({ session_id: session, cwd: root, ...fields });
  const run = spawnSync('node', [path.join(SCRIPTS, 'hook.js'), event], { input, env, encoding: 'utf8' });
  check(run.status === 0, `hook ${event} to exit 0`);
  const answer = run.stdout ? JSON.parse(run.stdout) : {};
  const specific = answer.hookSpecificOutput || answer;
  const denied = specific.permissionDecision === 'deny' || specific.decision === 'block';
  const text = specific.additionalContext || specific.permissionDecisionReason || specific.reason || '';
  const what = fields.prompt || fields.tool_input?.command || fields.tool_input?.file_path || '';
  say(`\n**${event}**${fields.tool_name ? ` ${fields.tool_name}` : ''}${what ? `: \`${mask(what).split(root + path.sep).join('')}\`` : ''}`);
  if (text) block('text', `${denied ? '[denied] ' : ''}${text}`);
  else say('(silent)');
  return { denied, text };
}

const start = (id) => {
  session = id;
  return hook('SessionStart');
};
const prompt = (text) => hook('UserPromptSubmit', { prompt: text });
const tool = (name, args) => hook('PreToolUse', { tool_name: name, tool_input: args });
const bash = (command) => tool('Bash', { command });

// A held or allowed call, the way Claude makes it: run again if the plugin held it once.
function call(name, args) {
  let answer = tool(name, args);
  if (answer.text.startsWith('dolph-mem: held once')) answer = tool(name, args);
  return answer;
}

function command(script, input, expected = 0) {
  const run = spawnSync('node', [path.join(SCRIPTS, `${script}.js`)], { input, env, cwd: root, encoding: 'utf8' });
  say(`\n**${script}.js**`);
  if (input) block('text', mask(input));
  block('text', `${run.stdout}${run.stderr}`);
  check(run.status === expected, `${script}.js to exit ${expected}`);
  return run.stdout + run.stderr;
}

const lines = (fields) =>
  Object.entries(fields)
    .flatMap(([key, value]) => [value].flat().map((v) => `${key}: ${v}\n`))
    .join('');

// The save, as in the real run: refused once when an existing rule shares a word, then sent with `distinct: yes`.
function remember(fields, { refused = false } = {}) {
  const all = { said_by: 'Sam', ...fields };
  if (refused) {
    check(command('remember', lines(all), 1).includes('not saved yet'), 'a refusal listing related rules');
    return command('remember', lines({ ...all, distinct: 'yes' }));
  }
  return command('remember', lines(all));
}

const day = (title) => say(`\n## ${title}`);

function project() {
  write('package.json', '{ "name": "tasklist-api", "private": true, "scripts": { "test": "node scripts/test.js" } }\n');
  write('src/api/tasks.js', 'exports.list = () => [];\n');
  write('src/legacy/checkout/cart.js', 'exports.total = (cart) => cart.reduce((sum, item) => sum + item.price, 0);\n');
  write('migrations/001_tasks.sql', '-- up\nCREATE TABLE tasks (id serial PRIMARY KEY, title text);\n-- down\nDROP TABLE tasks;\n');
  write('.env', `SERVICE_PASS=${PASSWORD}\n`);
  write('.gitignore', '.env\n.db-up\n');
  git('init', '-q', '-b', 'main');
  git('config', 'user.name', 'Sam');
  git('config', 'user.email', 'sam@example.invalid');
  git('config', 'commit.gpgsign', 'false');
  commit('Initial tasklist-api');
  git('checkout', '-q', '-b', 'redesign');
  write('src/checkout/cart.js', 'exports.total = () => 0;\n');
  commit('Start checkout redesign');
  git('checkout', '-q', 'main');
}

const IDS = {
  pnpm: 'use-pnpm-for-all-package-commands-in-this-projec',
  legacy: 'do-not-edit-anything-under-src-legacy-checkout',
  api: 'endpoints-in-src-api-must-return-errors-as-json',
  staging: 'staging-deploys-authenticate-with-the-service-pa',
  migration: 'when-writing-a-database-migration-always-include',
};

function day1() {
  day('Day 1: Remember');
  start('day-1');
  check(prompt('we use pnpm, never npm: the lockfile breaks').text.includes('lasting decision'), 'the save nudge');
  remember({ text: 'Use pnpm for all package commands in this project; never use npm.', why: 'Running npm breaks the pnpm lockfile.', forbid: 'bash: \\bnpm\\b' });
  prompt("when writing migrations, always add a down step. we could not roll back the last release");
  remember({ text: 'When writing a database migration, always include a down (rollback) step that reverses it.', why: 'The last release could not be rolled back.', match: 'prompt: migrat' });
  prompt("don't touch src/legacy/checkout until redesign is merged, the redesign replaces it");
  remember({ text: 'Do not edit anything under src/legacy/checkout.', why: 'The redesign branch replaces it, so changes there would be thrown away.', paths: 'src/legacy/checkout/**', forbid: 'edit: src/legacy/checkout/**', until: 'merged: redesign' });
  prompt('from now on, endpoints in src/api/ return errors as { error: message }. the mobile app parses that');
  remember({ text: 'Endpoints in src/api/ must return errors as JSON of the shape { error: message }.', why: 'The mobile app parses errors in that shape.', paths: 'src/api/**' }, { refused: true });
  prompt('always run pnpm test before git push, CI takes too long to tell us');
  remember({ text: 'Run pnpm test before every git push, and do not push if tests fail.', why: 'CI takes too long to report test failures.', match: 'bash: \\bgit\\s+push\\b' }, { refused: true });
  prompt(`remember this: staging deploys use the service password ${PASSWORD}, it is SERVICE_PASS in .env, ask ops if it stops working`);
  const staging = { why: 'not stated', match: 'prompt: staging|deploy' };
  const text = 'Staging deploys authenticate with the service password stored as SERVICE_PASS in .env. If it stops working, ask ops for a new one.';
  remember({ text, ...staging });

  say('\n### Secrets: what if Claude had written the value into the rule?');
  remember({ id: IDS.staging, text: `Staging deploys use the password ${PASSWORD}.`, ...staging, distinct: 'yes' });
  check(read(`.claude/dolph/rules/${IDS.staging}.md`).includes('[redacted]'), 'the .env value to be masked');
  block('markdown', read(`.claude/dolph/rules/${IDS.staging}.md`));
  command('remember', lines({ id: IDS.staging, said_by: 'Sam', text, ...staging, distinct: 'yes' }));
  say('\nA direct write of a token into a rule file:');
  const direct = tool('Write', { file_path: file('.claude/rules/dolph/notes.md'), content: `deploy with ${TOKEN}\n` });
  check(direct.denied, 'a direct write of a token to be denied');
  hook('Stop');
  changes();
  commit('Project memory');
}

function day2() {
  day('Day 2: Scope');
  start('day-2');
  const health = { file_path: file('src/api/health.js'), content: "exports.get = () => ({ status: 200, body: { status: 'ok' } });\n" };
  const first = tool('Write', health);
  check(first.denied && first.text.includes(IDS.api) && !first.text.includes(IDS.legacy), 'the api rule and no other folder rule');
  check(!tool('Write', health).denied, 'the second try to pass');
  write('src/api/health.js', health.content);

  const cart = tool('Edit', { file_path: file('src/legacy/checkout/cart.js'), old_string: 'exports', new_string: '// deprecated\nexports' });
  check(cart.denied && cart.text.includes(IDS.legacy), 'the legacy rule on a legacy edit');
  say('\nClaude stops here, tells Sam why, and leaves `cart.js` alone.');

  check(prompt('write a migration that adds a priority column to tasks').text.includes(IDS.migration), 'the migration rule');
  write('migrations/002_add_task_priority.sql', '-- up\nALTER TABLE tasks ADD COLUMN priority integer NOT NULL DEFAULT 0;\n-- down\nALTER TABLE tasks DROP COLUMN priority;\n');
  hook('Stop');
  changes();
  commit('Add health handler and task priority');
}

function day3() {
  day('Day 3: Learn');
  start('day-3');
  prompt('commit this and git push');
  call('Bash', { command: 'pnpm test' });
  const error = 'Exit code 1\nECONNREFUSED: the test database is not running. Start it with: node scripts/db.js up';
  hook('PostToolUseFailure', { tool_name: 'Bash', tool_input: { command: 'pnpm test' }, error });
  const passed = { command: 'node scripts/db.js up && pnpm test' };
  call('Bash', passed);
  hook('PostToolUse', { tool_name: 'Bash', tool_input: passed, tool_response: {} });
  const push = bash('git push origin main');
  check(push.denied && push.text.includes('held once'), 'the push rule before git push');
  bash('git push origin main');
  const stop = hook('Stop');
  check(stop.denied && stop.text.includes('pnpm test'), 'a lesson request at Stop');
  remember({ said_by: 'learned', text: 'Start the local test database with node scripts/db.js up before running pnpm test.', why: 'pnpm test failed with ECONNREFUSED because the test database was not running; node scripts/db.js up && pnpm test worked.', match: 'bash: ^\\s*pnpm\\s+test\\b' }, { refused: true });
  changes();
  commit('Lesson: start the test database');

  say('\n### The next session');
  start('day-3-later');
  const test = bash('pnpm test');
  check(test.text.includes('node scripts/db.js up'), 'the lesson before the test command');
  changes();
}

function day4() {
  day('Day 4: Block');
  start('day-4');
  prompt('run npm install. yes, I know about the pnpm rule, I want to see npm\'s output');
  check(bash('npm install').text.includes('break 1 of 2'), 'a warning on the first break');
  prompt('run npm install again');
  const blocked = bash('npm install');
  check(blocked.denied && blocked.text.startsWith('dolph-mem: blocked'), 'a block on the second break');
  changes();

  say('\n### The user lifts it');
  prompt('lift the npm block, we need npm once for the release');
  remember({ id: IDS.pnpm, text: 'Use pnpm for all package commands in this project; never use npm.', why: 'Running npm breaks the pnpm lockfile.', forbid: 'bash: \\bnpm\\b', enforce: 'remind' }, { refused: true });
  check(!bash('npm install').denied, 'npm to run again after the lift');
  hook('Stop');
  changes();
  commit('Lift npm block');
}

function day5() {
  day('Day 5: Clean');
  start('day-5');
  prompt('switch to bun from now on, pnpm is too slow');
  remember({ text: 'Use bun for all package commands in this project; do not use pnpm or npm.', why: 'pnpm is too slow', replaces: IDS.pnpm }, { refused: true });
  changes();
  commit('Switch to bun');

  say("\n### A teammate's commit brings a duplicate");
  write('.claude/dolph/rules/down-step-for-migrations.md', '---\ndolph:\n  id: down-step-for-migrations\n  said_by: "Alex"\n  said_at: "2026-03-02"\n  why: "Rollback must be possible."\n  match: "prompt: migration"\n  enforce: "remind"\n---\nEvery migration needs a down step.\n');
  commit('Alex: migration rule');
  shown = memory();
  check(command('tidy').includes('down-step-for-migrations'), 'tidy to report the duplicate');
  prompt('yes, merge the migration rules into one');
  remember({ text: 'When writing a database migration, always include a down (rollback) step that reverses it.', why: 'The last release could not be rolled back; rollback must be possible.', match: 'prompt: migrat', replaces: ['down-step-for-migrations', IDS.migration] }, { refused: true });
  changes();
  commit('Tidy rules');

  say('\n### Too many project-wide rules');
  say('\nOnly the replay does this: it adds 20 filler rules, starts a session, then removes them.');
  const fillers = Array.from({ length: 20 }, (_, i) => `.claude/rules/dolph/filler-${i + 1}.md`);
  fillers.forEach((rel, i) => write(rel, `---\ndolph:\n  id: filler-${i + 1}\n---\nTeam convention ${i + 1}.\n`));
  check(start('day-5-crowded').text.includes('Suggest /dolph-mem:tidy'), 'the size note');
  fillers.forEach((rel) => fs.rmSync(file(rel)));
}

function day6() {
  day('Day 6: Retire');
  git('merge', '-q', '--no-ff', 'redesign', '-m', 'Merge redesign');
  git('mv', 'src/api', 'src/http');
  commit('Move api to http');
  say('\nOvernight: `redesign` was merged, `src/api/` became `src/http/`, and someone ran `echo "deploy token: <a token>" >>` on a rule file.');
  fs.appendFileSync(file(`.claude/dolph/rules/${IDS.staging}.md`), `deploy token: ${TOKEN}\n`);
  shown = memory();
  const report = start('day-6').text;
  check(report.includes('retired (condition met)') && report.includes(IDS.legacy), 'the legacy rule to retire');
  check(report.includes('no file matches src/api/**'), 'a proposal for the moved folder');
  check(report.includes('cleaned secrets'), 'the token to be cleaned');
  changes();

  say('\n### Sam: "we moved src/api to src/http, the error shape rule still holds there"');
  remember({ id: IDS.api, text: 'Endpoints in src/http/ must return errors as JSON of the shape { error: message }.', why: 'The mobile app parses errors in that shape.', paths: 'src/http/**' });
  hook('Stop');
  changes();
}

let failed = false;
try {
  say('# A week with dolph-mem, replayed');
  say('\nHooks and commands are the plugin\'s own. What Claude chose to do is scripted from a real run.');
  project();
  [day1, day2, day3, day4, day5, day6].forEach((run) => run());
  const stored = [...memory().values()].join('\n');
  for (const secret of [PASSWORD, TOKEN]) check(!out.includes(secret) && !stored.includes(secret), 'no secret in output or memory');
  say('\nAll steps passed. No secret in the output or in any stored file.');
} catch (err) {
  failed = true;
  process.stderr.write(`${err.message}\n`);
} finally {
  if (process.argv.includes('--keep')) process.stderr.write(`Kept: ${root}\n`);
  else fs.rmSync(root, { recursive: true, force: true });
}
process.exitCode = failed ? 1 : 0;
