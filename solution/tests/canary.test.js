'use strict';
// Plants secrets everywhere the plugin takes input, then looks for them in everything it stored or printed.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { project, fake } = require('./helpers');

const SCRIPTS = path.join(__dirname, '..', 'scripts');

test('no entry point stores or prints a planted secret', (t) => {
  const env = { root: 'rootvalue-canary', nested: 'nestedvalue-canary', local: 'localvalue-canary' };
  const secrets = [...Object.values(env), fake.github, fake.openai, fake.gitlab, fake.aws];
  const cwd = project(t, {
    '.env': `ROOT_PASS=${env.root}\n`,
    'apps/api/.env': `API_PASS=${env.nested}\n`,
    'apps/api/.env.local': `LOCAL_PASS=${env.local}\n`,
    'src/app.js': '',
  });
  const [a, b, c, d, e, f, g] = secrets;
  const all = secrets.join(' ');
  const printed = [];
  const vars = { ...process.env, CLAUDE_PROJECT_DIR: cwd };
  const node = (script, args, input) => {
    const out = spawnSync(process.execPath, [path.join(SCRIPTS, script), ...args], { cwd, input, encoding: 'utf8', env: vars });
    printed.push(out.stdout, out.stderr);
    return out;
  };
  const hook = (event, extra) => node('hook.js', [event], JSON.stringify({ cwd, session_id: 's1', ...extra }));
  const bash = (event, command, extra) => hook(event, { tool_name: 'Bash', tool_input: { command }, ...extra });
  const command = (script, lines) => {
    const out = node(script, [], lines.join('\n'));
    assert.strictEqual(out.status, 0, out.stderr);
  };

  command('remember.js', [`text: Deploys use ${a} and ${d}`, `why: because ${b}`, 'match: prompt: deploy', `until: ${c} is rotated`]);
  command('remember.js', [`text: Run npm test with ${e}`, `why: ${f}`, `forbid: bash: yarn ${g}`, 'distinct: yes']);
  command('remember.js', [`text: Source files stay small`, `why: ${g}`, `paths: src/${a}/**`, 'distinct: yes']);

  hook('SessionStart', { source: 'startup' });
  hook('UserPromptSubmit', { prompt: `from now on deploy with ${all}` });
  hook('PreToolUse', { tool_name: 'Write', tool_input: { file_path: path.join(cwd, '.claude/rules/dolph/x.md'), content: all } });
  bash('PreToolUse', `deploy ${all}`);
  bash('PostToolUseFailure', `deploy --key ${all}`, { error: `denied for ${all}` });
  bash('PostToolUse', `echo ${a}`);
  bash('PostToolUse', `deploy --token ${all} --retry`);
  hook('Stop', {});

  const ids = () => fs.readdirSync(path.join(cwd, '.claude/rules/dolph')).map((n) => n.slice(0, -3));
  const [first, second] = ids();
  command('break.js', [`id: ${first}`]);
  command('tidy.js', []);
  command('retire.js', [`keep: ${first}`, `why: ${all}`]);
  command('retire.js', [`retire: ${second}`, `why: ${all}`]);

  // As a Bash `echo >` would: past the write path.
  const byHand = path.join(cwd, '.claude/rules/dolph/by-hand.md');
  fs.writeFileSync(byHand, `---\ndolph:\n  id: by-hand\n---\n${all}\n`);
  hook('Stop', {});

  const stored = fs
    .readdirSync(cwd, { recursive: true })
    .filter((rel) => !path.basename(rel).startsWith('.env') && fs.statSync(path.join(cwd, rel)).isFile());
  assert.ok(stored.length >= 5, stored.join());
  for (const secret of secrets) {
    for (const rel of stored) assert.ok(!rel.includes(secret) && !fs.readFileSync(path.join(cwd, rel), 'utf8').includes(secret), `${secret.slice(0, 6)} in ${rel}`);
    assert.ok(!printed.some((out) => out.includes(secret)), `${secret.slice(0, 6)} printed`);
  }
});
