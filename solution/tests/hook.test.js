'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { spawnSync } = require('child_process');
const fs = require('fs');
const rules = require('../scripts/lib/rules');
const retire = require('../scripts/lib/retire');
const { project, read, exists, fake } = require('./helpers');

const HOOK = path.join(__dirname, '..', 'scripts', 'hook.js');
const EVENTS = ['SessionStart', 'UserPromptSubmit', 'PreToolUse', 'PostToolUse', 'PostToolUseFailure', 'SubagentStart', 'Stop'];
const env = { ...process.env };
delete env.CLAUDE_PROJECT_DIR; // the input's cwd decides the project in these tests
const run = (event, input) => spawnSync(process.execPath, [HOOK, event], { input, encoding: 'utf8', env });

function context(event, input) {
  const { status, stdout } = run(event, JSON.stringify(input));
  assert.strictEqual(status, 0);
  if (!stdout) return '';
  const out = JSON.parse(stdout).hookSpecificOutput;
  assert.strictEqual(out.hookEventName, event);
  return out.additionalContext;
}

for (const event of EVENTS) {
  test(`${event} is silent and succeeds`, () => {
    for (const input of ['', 'not json{', JSON.stringify({ hook_event_name: event, cwd: __dirname })]) {
      const { status, stdout } = run(event, input);
      assert.deepStrictEqual([status, stdout], [0, ''], `input ${JSON.stringify(input)}`);
    }
  });
}

test('unknown or missing event is silent and succeeds', () => {
  for (const event of ['Nope', 'toString']) assert.strictEqual(run(event, '{}').status, 0);
});

test('hooks.json registers every event through the plugin root', () => {
  const { hooks } = require('../hooks/hooks.json');
  assert.deepStrictEqual(Object.keys(hooks), EVENTS);
  for (const event of EVENTS) {
    assert.strictEqual(hooks[event][0].hooks[0].command, `node "\${CLAUDE_PLUGIN_ROOT}/scripts/hook.js" ${event}`);
  }
});

test('a decision prompt gets a nudge, an ordinary one nothing, and nothing is stored', (t) => {
  const cwd = project(t);
  const prompt = 'From now on, never edit files under src/legacy';
  assert.match(context('UserPromptSubmit', { cwd, prompt }), /dolph-mem:remember/);
  assert.strictEqual(context('UserPromptSubmit', { cwd, prompt: 'fix the failing test in cart.spec.ts' }), '');
  assert.deepStrictEqual(fs.readdirSync(cwd), []);
});

test('SessionStart lists saved rules and changes no file', (t) => {
  const cwd = project(t);
  assert.strictEqual(context('SessionStart', { cwd }), '');
  rules.save(cwd, { text: 'Do not edit legacy checkout.', why: 'redesign', paths: ['src/legacy/**'] });
  const files = () => fs.readdirSync(cwd, { recursive: true }).sort();
  const before = files();
  assert.match(context('SessionStart', { cwd }), /src\/legacy\/\*\*/);
  assert.deepStrictEqual(files(), before);
});

test('PreToolUse approves the remember skill and stays silent otherwise', (t) => {
  const cwd = project(t);
  const call = (tool_name, tool_input) => run('PreToolUse', JSON.stringify({ cwd, tool_name, tool_input })).stdout;
  const out = JSON.parse(call('Skill', { skill: 'dolph-mem:remember' })).hookSpecificOutput;
  assert.deepStrictEqual([out.hookEventName, out.permissionDecision], ['PreToolUse', 'allow']);
  assert.strictEqual(call('Bash', { command: 'ls' }), '');
});

// The whole hookSpecificOutput, or {} when the hook is silent.
function fire(event, input) {
  const { status, stdout } = run(event, JSON.stringify(input));
  assert.strictEqual(status, 0);
  return stdout ? JSON.parse(stdout).hookSpecificOutput : {};
}

const tool = (cwd, tool_name, tool_input, session_id = 's1') => fire('PreToolUse', { cwd, session_id, tool_name, tool_input });
const file = (cwd, rel) => ({ file_path: path.join(cwd, rel) });
const ask = (cwd, prompt) => fire('UserPromptSubmit', { cwd, session_id: 's1', prompt }).additionalContext || '';

function scoped(t) {
  const cwd = project(t);
  rules.save(cwd, { text: 'Never edit src/legacy.', why: 'frozen', paths: ['src/legacy/**'] });
  rules.save(cwd, { text: 'Make migrations reversible.', why: 'rollbacks', match: 'prompt: migration' });
  rules.save(cwd, { text: 'Run npm test first.', why: 'CI', match: 'bash: git push' });
  return cwd;
}

test('a matching prompt shows a task rule once', (t) => {
  const cwd = scoped(t);
  assert.strictEqual(ask(cwd, 'fix the navbar colour'), '');
  assert.match(ask(cwd, 'add a migration for orders'), /reversible\. \(why: rollbacks\)/);
  assert.strictEqual(ask(cwd, 'another migration'), '');
});

test('project-wide rules show only when added or changed after the session started', (t) => {
  const cwd = project(t);
  rules.save(cwd, { text: 'Use pnpm.' });
  fire('SessionStart', { cwd, session_id: 's1', source: 'startup' });
  assert.strictEqual(ask(cwd, 'hello'), '');
  rules.save(cwd, { text: 'Use tabs.' });
  const shown = ask(cwd, 'hello');
  assert.match(shown, /Use tabs/);
  assert.doesNotMatch(shown, /Use pnpm/);
});

test('the first edit in scope is held, the retry passes', (t) => {
  const cwd = scoped(t);
  assert.deepStrictEqual(tool(cwd, 'Edit', file(cwd, 'src/new/cart.js')), {});
  const held = tool(cwd, 'Edit', file(cwd, 'src/legacy/cart.js'));
  assert.strictEqual(held.permissionDecision, 'deny');
  assert.match(held.permissionDecisionReason, /Never edit src\/legacy[\s\S]*run the call again/);
  assert.deepStrictEqual(tool(cwd, 'Edit', file(cwd, 'src/legacy/cart.js')), {});
});

test('a read adds context, and the edit after it is not held', (t) => {
  const cwd = scoped(t);
  const read = tool(cwd, 'Read', file(cwd, 'src/legacy/cart.js'));
  assert.match(read.additionalContext, /Never edit src\/legacy/);
  assert.strictEqual(read.permissionDecision, undefined);
  assert.deepStrictEqual(tool(cwd, 'Write', file(cwd, 'src/legacy/cart.js')), {});
});

test('a moment rule holds its command, and compact makes it hold again', (t) => {
  const cwd = scoped(t);
  const push = () => tool(cwd, 'Bash', { command: 'git push origin main' }).permissionDecision;
  assert.strictEqual(push(), 'deny');
  assert.strictEqual(push(), undefined);
  fire('SessionStart', { cwd, session_id: 's1', source: 'compact' });
  assert.strictEqual(push(), 'deny');
});

test('without a session id a rule is context, never a deny', (t) => {
  const cwd = scoped(t);
  const out = fire('PreToolUse', { cwd, tool_name: 'Edit', tool_input: file(cwd, 'src/legacy/cart.js') });
  assert.match(out.additionalContext, /Never edit/);
  assert.strictEqual(out.permissionDecision, undefined);
});

test('state that cannot be written means no deny', (t) => {
  const cwd = scoped(t);
  const dir = path.join(cwd, '.dolph');
  fs.mkdirSync(dir);
  fs.chmodSync(dir, 0o500);
  const out = tool(cwd, 'Bash', { command: 'git push' });
  fs.chmodSync(dir, 0o700); // before the temp project is removed
  assert.strictEqual(out.permissionDecision, undefined);
});

test('main conversation and each subagent are held once each', (t) => {
  const cwd = scoped(t);
  const push = (agent_id) =>
    fire('PreToolUse', { cwd, session_id: 's1', agent_id, tool_name: 'Bash', tool_input: { command: 'git push' } }).permissionDecision;
  for (const agent of ['a1', undefined, 'a2']) assert.deepStrictEqual([push(agent), push(agent)], ['deny', undefined], agent);
});

const start = (cwd) => context('SessionStart', { cwd, session_id: 's1', source: 'startup' });
const day = (offset) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);

test('SessionStart retires a passed date and leaves today alone', (t) => {
  const cwd = project(t);
  rules.save(cwd, { text: 'Old freeze.', until: `date: ${day(-1)}` });
  rules.save(cwd, { text: 'Live freeze.', until: `date: ${day(0)}` });
  const out = start(cwd);
  assert.match(out, /1 project-wide rule is loaded[\s\S]*no longer apply:\n- old-freeze — Old freeze\./);
  assert.doesNotMatch(out, /live-freeze|may no longer/);
  assert.ok(exists(cwd, '.claude/dolph/retired/old-freeze.md'));
  assert.ok(exists(cwd, '.claude/rules/dolph/live-freeze.md'));
});

test('SessionStart proposes free-text and stale rules, not kept ones', (t) => {
  const cwd = project(t);
  rules.save(cwd, { text: 'Wait for sign-off.', until: 'the client signs off' });
  rules.save(cwd, { text: 'Legacy frozen.', paths: ['src/legacy/**'] });
  const before = read(cwd, '.claude/rules/dolph/wait-for-sign-off.md');
  const out = start(cwd);
  assert.match(out, /wait-for-sign-off — Wait for sign-off\. — is this met yet: the client signs off/);
  assert.match(out, /legacy-frozen — Legacy frozen\. — no file matches src\/legacy\/\*\*/);
  assert.strictEqual(read(cwd, '.claude/rules/dolph/wait-for-sign-off.md'), before);
  retire.keep(cwd, 'legacy-frozen');
  assert.doesNotMatch(start(cwd), /legacy-frozen — Legacy frozen\. —/);
});

test('SessionStart shows 5 proposals and names the rest', (t) => {
  const cwd = project(t);
  for (let n = 1; n <= 7; n++) rules.save(cwd, { id: `r${n}`, text: `Rule ${n}.`, until: 'later' });
  const out = start(cwd);
  assert.strictEqual(out.match(/^- r\d — /gm).length, 5);
  assert.match(out, /^also: r6, r7$/m);
});

test('a rule that cannot be retired does not stop the index', (t) => {
  const cwd = project(t, { '.claude/dolph/retired': 'a file where the folder goes' });
  rules.save(cwd, { id: 'old', text: 'Old.', paths: ['**'], until: `date: ${day(-1)}` });
  assert.match(start(cwd), /- old \[\*\*\]: Old\./);
});

test('a failure, then what worked, blocks one Stop with a top-level decision', (t) => {
  const cwd = project(t);
  const bash = (event, command, extra) =>
    run(event, JSON.stringify({ cwd, session_id: 's1', tool_name: 'Bash', tool_input: { command }, ...extra }));
  const stop = (extra) => run('Stop', JSON.stringify({ cwd, session_id: 's1', ...extra })).stdout;
  assert.strictEqual(bash('PostToolUseFailure', 'npm test', { error: 'Exit code 1' }).stdout, '');
  bash('PostToolUse', 'pnpm test', { tool_input: { command: 'pnpm test', run_in_background: true } });
  assert.strictEqual(stop(), '');
  assert.strictEqual(bash('PostToolUse', 'pnpm test').stdout, '');
  assert.strictEqual(stop({ stop_hook_active: true }), '');
  const out = JSON.parse(stop());
  assert.deepStrictEqual(Object.keys(out), ['decision', 'reason']);
  assert.strictEqual(out.decision, 'block');
  assert.match(out.reason, /pnpm test/);
  assert.strictEqual(stop(), '');
});

test('an interrupted call is not logged', (t) => {
  const cwd = project(t);
  const input = { cwd, session_id: 's1', tool_name: 'Bash', tool_input: { command: 'npm test' }, error: 'x', is_interrupt: true };
  run('PostToolUseFailure', JSON.stringify(input));
  assert.strictEqual(exists(cwd, '.dolph/state.json'), false);
});

test('SessionStart nudges over 20 project-wide rules and changes nothing', (t) => {
  const cwd = project(t, { '.claude/rules/dolph/broken.md': 'no frontmatter' });
  for (let n = 0; n < 5; n++) rules.save(cwd, { text: `rule ${n}` });
  assert.ok(!context('SessionStart', { cwd }).includes('/dolph-mem:tidy'));
  for (let n = 5; n < 21; n++) rules.save(cwd, { text: `rule ${n}` });
  const names = () => fs.readdirSync(path.join(cwd, '.claude/rules/dolph')).sort();
  const before = names();
  const out = context('SessionStart', { cwd });
  assert.match(out, /21 project-wide rules are loaded/);
  assert.match(out, /21 project-wide rules, .*limits 20 and 4000.*\/dolph-mem:tidy/);
  assert.deepStrictEqual(names(), before);
});

const bash = (cwd, command, session_id = 's1', agent_id) =>
  fire('PreToolUse', { cwd, session_id, agent_id, tool_name: 'Bash', tool_input: { command } });
const enforced = (t, extra) => {
  const cwd = project(t);
  rules.save(cwd, { text: 'Use pnpm.', why: 'lockfile', forbid: 'bash: \\bnpm test\\b', ...extra });
  return cwd;
};
const times = (cwd) => JSON.parse(read(cwd, '.dolph/state.json')).breaks?.['use-pnpm']?.count || 0;

test('held once, then warned, then blocked in every session', (t) => {
  const cwd = enforced(t, { paths: ['web/**'] });
  const held = bash(cwd, 'npm test');
  assert.match(held.permissionDecisionReason, /held once[\s\S]*Use pnpm/);
  assert.strictEqual(times(cwd), 0);
  const warned = bash(cwd, 'npm test');
  assert.strictEqual(warned.permissionDecision, undefined);
  assert.match(warned.additionalContext, /break 1 of 2/);
  const denied = bash(cwd, 'cd web && npm test --secretflag');
  assert.strictEqual(denied.permissionDecision, 'deny');
  assert.match(denied.permissionDecisionReason, /blocked[\s\S]*Use pnpm\. \(why: lockfile\)/);
  assert.doesNotMatch(denied.permissionDecisionReason, /secretflag/);
  assert.strictEqual(rules.list(cwd)[0].enforce, 'block');
  for (const session of ['s2', 's2', undefined]) assert.strictEqual(bash(cwd, 'npm test', session ?? null).permissionDecision, 'deny');
  assert.deepStrictEqual(bash(cwd, 'pnpm test'), {});
});

test('a project-wide rule counts at once after SessionStart, in subagents too', (t) => {
  for (const agent of [undefined, 'a1']) {
    const cwd = enforced(t);
    fire('SessionStart', { cwd, session_id: 's1', source: 'startup' });
    assert.match(bash(cwd, 'npm test', 's1', agent).additionalContext, /break 1 of 2/);
    assert.strictEqual(times(cwd), 1);
  }
});

test('no session id counts nothing and never denies a reminder', (t) => {
  const cwd = enforced(t);
  const out = bash(cwd, 'npm test', null);
  assert.strictEqual(out.permissionDecision, undefined);
  assert.match(out.additionalContext, /Use pnpm/);
  assert.ok(!exists(cwd, '.dolph/state.json'));
});

test('a break that cannot be stored does not deny', (t) => {
  const cwd = enforced(t);
  fire('SessionStart', { cwd, session_id: 's1', source: 'startup' });
  fs.chmodSync(path.join(cwd, '.dolph'), 0o500);
  const out = bash(cwd, 'npm test');
  fs.chmodSync(path.join(cwd, '.dolph'), 0o700);
  assert.strictEqual(out.permissionDecision, undefined);
});

test('a forbidden edit is held, and a reported break gets a nudge', (t) => {
  const cwd = project(t);
  rules.save(cwd, { text: 'Do not edit src/gen.', forbid: 'edit: src/gen/**' });
  assert.strictEqual(tool(cwd, 'Edit', file(cwd, 'src/gen/api.ts')).permissionDecision, 'deny');
  assert.deepStrictEqual(tool(cwd, 'Read', file(cwd, 'src/gen/api.ts')), {});
  assert.match(context('UserPromptSubmit', { cwd, prompt: 'you edited src/gen again, I told you not to' }), /record a break/);
});

const RULE_DIR = '.claude/rules/dolph';
const note = (id, text) => `---\ndolph:\n  id: ${id}\n---\n${text}\n`;

test('SessionStart cleans stored secrets and says how many files', (t) => {
  const cwd = project(t, { [`${RULE_DIR}/a.md`]: note('a', `Use ${fake.github}`), [`${RULE_DIR}/b.md`]: note('b', `Key ${fake.openai}`) });
  const out = context('SessionStart', { cwd });
  assert.match(out, /cleaned secrets from 2 stored files\./);
  assert.ok(!out.includes(fake.github) && !out.includes(fake.openai));
});

test('Stop cleans a hand-written token', (t) => {
  const cwd = project(t, { [`${RULE_DIR}/a.md`]: note('a', `Use ${fake.github}`) });
  run('Stop', JSON.stringify({ cwd, session_id: 's1', stop_hook_active: true }));
  assert.ok(!read(cwd, `${RULE_DIR}/a.md`).includes(fake.github));
});

test('a direct edit that would store a secret is denied', (t) => {
  const cwd = project(t);
  const write = (rel, content) => tool(cwd, 'Write', { ...file(cwd, rel), content });
  const denied = write(`${RULE_DIR}/x.md`, `key ${fake.openai}`);
  assert.strictEqual(denied.permissionDecision, 'deny');
  assert.match(denied.permissionDecisionReason, /remember command/);
  assert.ok(!denied.permissionDecisionReason.includes(fake.openai.slice(3, 11)));
  assert.deepStrictEqual(tool(cwd, 'Edit', { ...file(cwd, `${RULE_DIR}/x.md`), new_string: 'Use pnpm.' }), {});
  assert.deepStrictEqual(write('src/config.js', `key ${fake.openai}`), {});
  const multi = { ...file(cwd, 'CLAUDE.md'), edits: [{ new_string: 'fine' }, { new_string: fake.github }] };
  assert.strictEqual(tool(cwd, 'MultiEdit', multi).permissionDecision, 'deny');
  const notebook = { notebook_path: path.join(cwd, '.dolph/n.ipynb'), new_source: fake.github };
  assert.strictEqual(tool(cwd, 'NotebookEdit', notebook).permissionDecision, 'deny');
});

test('hook output is redacted, and ids that look secret-named keep their text', (t) => {
  const cwd = project(t, { '.env': 'DB_PASS=correcthorse\n' });
  const dir = path.join(cwd, '.claude/dolph/rules');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'use-token.md'), '---\ndolph:\n  id: use-token\n  match: "prompt: deploy"\n---\nDeploy with correcthorse.\n');
  assert.match(ask(cwd, 'deploy it'), /- use-token — Deploy with \[redacted\]\./);
});

test('an unreadable .env silences context but keeps denies, without details', (t) => {
  const cwd = project(t);
  rules.save(cwd, { text: 'Use pnpm.', forbid: 'bash: npm test', enforce: 'block' });
  rules.save(cwd, { text: 'Deploy slowly.', match: 'prompt: deploy' });
  fs.symlinkSync(path.join(cwd, 'missing'), path.join(cwd, '.env'));
  const quiet = run('UserPromptSubmit', JSON.stringify({ cwd, prompt: 'deploy' }));
  assert.deepStrictEqual([quiet.status, quiet.stdout], [0, '']);
  for (const denied of [bash(cwd, 'npm test'), tool(cwd, 'Write', { ...file(cwd, 'CLAUDE.md'), content: 'x' })]) {
    assert.strictEqual(denied.permissionDecision, 'deny');
    assert.match(denied.permissionDecisionReason, /\.env file cannot be read/);
    assert.doesNotMatch(denied.permissionDecisionReason, /pnpm/);
  }
});

test('Stop still asks for its lesson when the sweep throws', (t) => {
  const cwd = project(t, { 'boom.js': '' });
  const sweepFile = require.resolve('../scripts/lib/sweep');
  fs.writeFileSync(path.join(cwd, 'boom.js'), `require(${JSON.stringify(sweepFile)}).sweep = () => { throw new Error('boom'); };\n`);
  const input = { cwd, session_id: 's1', tool_name: 'Bash' };
  run('PostToolUseFailure', JSON.stringify({ ...input, tool_input: { command: 'npm test' }, error: 'Exit code 1' }));
  run('PostToolUse', JSON.stringify({ ...input, tool_input: { command: 'pnpm test' } }));
  const out = spawnSync(process.execPath, ['-r', path.join(cwd, 'boom.js'), HOOK, 'Stop'], { input: JSON.stringify({ cwd, session_id: 's1' }), encoding: 'utf8', env });
  assert.strictEqual(JSON.parse(out.stdout).decision, 'block');
});

const launch = (cwd, id, prompt, more = { subagent_type: 'general-purpose' }) =>
  ({ cwd, session_id: 's1', tool_name: 'Agent', tool_use_id: id, tool_input: { prompt, ...more } });
const started = (cwd, agent, type = 'general-purpose') => context('SubagentStart', { cwd, session_id: 's1', agent_id: agent, agent_type: type });
function delegating(t) {
  const cwd = project(t);
  rules.save(cwd, { id: 'down-step', text: 'Write a down step.', match: 'prompt: migrat' });
  return cwd;
}
const queueLaunch = (input) => assert.strictEqual(run('PreToolUse', JSON.stringify(input)).stdout, '');

test('a task rule reaches the subagent whose task matches, and the launch gets no decision', (t) => {
  const cwd = delegating(t);
  queueLaunch(launch(cwd, 't1', 'write the migration for orders'));
  queueLaunch(launch(cwd, 't2', 'rename a button'));
  assert.ok(!read(cwd, '.dolph/state.json').includes('orders'));
  assert.match(started(cwd, 'a1'), /down-step — Write a down step\./);
  assert.strictEqual(started(cwd, 'a2'), '');
});

test('queued launches are taken by type, and one without a type is general-purpose', (t) => {
  const cwd = delegating(t);
  queueLaunch(launch(cwd, 't1', 'migrate', {}));
  assert.strictEqual(started(cwd, 'a1', 'Explore'), '');
  assert.match(started(cwd, 'a2'), /down-step/);
});

test('a failed launch leaves no rule behind', (t) => {
  const cwd = delegating(t);
  queueLaunch(launch(cwd, 't1', 'migrate'));
  run('PostToolUseFailure', JSON.stringify({ ...launch(cwd, 't1', 'migrate'), error: 'denied' }));
  queueLaunch(launch(cwd, 't2', 'rename a button'));
  assert.strictEqual(started(cwd, 'a1'), '');
});

test('with no task rule a launch writes nothing', (t) => {
  const cwd = project(t);
  queueLaunch(launch(cwd, 't1', 'migrate'));
  assert.ok(!exists(cwd, '.dolph'));
});

test('a piped failing test is logged without its pipe', (t) => {
  const cwd = project(t);
  const input = { cwd, session_id: 's1', tool_name: 'Bash', tool_input: { command: 'pnpm test 2>&1 | tail -50' } };
  run('PostToolUse', JSON.stringify({ ...input, tool_response: { stdout: ' ELIFECYCLE  Test failed.', stderr: '' } }));
  const [entry] = JSON.parse(read(cwd, '.dolph/state.json')).failures;
  assert.deepStrictEqual([entry.command, entry.error], ['pnpm test', 'ELIFECYCLE Test failed.']);
});
