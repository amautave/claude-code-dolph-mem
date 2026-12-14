'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { spawnSync } = require('child_process');
const fs = require('fs');
const rules = require('../scripts/lib/rules');
const { project } = require('./helpers');

const HOOK = path.join(__dirname, '..', 'scripts', 'hook.js');
const EVENTS = ['SessionStart', 'UserPromptSubmit', 'PreToolUse', 'PostToolUse', 'Stop'];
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
