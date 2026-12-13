'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { spawnSync } = require('child_process');

const HOOK = path.join(__dirname, '..', 'scripts', 'hook.js');
const EVENTS = ['SessionStart', 'UserPromptSubmit', 'PreToolUse', 'PostToolUse', 'Stop'];
const run = (event, input) => spawnSync(process.execPath, [HOOK, event], { input, encoding: 'utf8' });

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
