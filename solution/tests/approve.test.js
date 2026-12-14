'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { approves } = require('../scripts/lib/approve');

const ROOT = path.join(__dirname, '..');
const SCRIPT = `${ROOT}/scripts/remember.js`;
const command = (script = SCRIPT, body = 'text: a\nwhy: b') => `node "${script}" <<'DOLPH'\n${body}\nDOLPH`;
const bash = (cmd) => approves('Bash', { command: cmd });

test('approves the save command and the skill', () => {
  for (const cmd of [command(), `${command()}\n`, command(`${ROOT}/skills/remember/../../scripts/remember.js`)]) {
    assert.ok(bash(cmd), cmd);
  }
  assert.ok(approves('Skill', { skill: 'dolph-mem:remember' }));
});

test('refuses everything else', () => {
  for (const cmd of [
    `${command()}\nrm -rf /`,
    `${command()}; rm -rf /`,
    command(SCRIPT, 'text: a\nDOLPH\nrm -rf /'),
    command().replace("<<'DOLPH'", '<<DOLPH'),
    command().replace("<<'DOLPH'", "<<'DOLPH' && rm -rf /"),
    command(`${ROOT}/$(touch x)/../scripts/remember.js`),
    command('/tmp/scripts/remember.js'),
    `rm -rf /\n${command()}`,
    `node "${SCRIPT}"`,
    `node "${SCRIPT}" <<'DOLPH'\ntext: a`,
    undefined,
  ]) assert.ok(!bash(cmd), String(cmd));
  assert.ok(!approves('Skill', { skill: 'remember' }));
  assert.ok(!approves('Write', { command: command() }));
  assert.ok(!approves('Bash', undefined));
});
