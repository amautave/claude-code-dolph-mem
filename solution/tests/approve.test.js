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

test('the retire command is approved in the same shape only', () => {
  const retire = command(`${ROOT}/scripts/retire.js`, 'retire: x\nwhy: y');
  assert.ok(bash(retire));
  assert.ok(bash(command(`${ROOT}/skills/retire/../../scripts/retire.js`, 'keep: x\nwhy: y')));
  assert.ok(approves('Skill', { skill: 'dolph-mem:retire' }));
  for (const cmd of [`${retire}\nrm -rf /`, retire.replace("<<'DOLPH'", '<<DOLPH'), command(`${ROOT}/scripts/hook.js`)]) {
    assert.ok(!bash(cmd), cmd);
  }
});

test('the tidy command is approved bare only', () => {
  const tidy = `node "${ROOT}/scripts/tidy.js"`;
  assert.ok(bash(tidy));
  assert.ok(bash(`node "${ROOT}/skills/tidy/../../scripts/tidy.js"\n`));
  assert.ok(approves('Skill', { skill: 'dolph-mem:tidy' }));
  for (const cmd of [`${tidy} --fix`, `${tidy}; ls`, `${tidy}\nls`, command(`${ROOT}/scripts/tidy.js`), `node ${ROOT}/scripts/tidy.js`]) {
    assert.ok(!bash(cmd), cmd);
  }
});

test('the break command is approved from the script and from the remember skill', () => {
  for (const script of [`${ROOT}/scripts/break.js`, `${ROOT}/skills/remember/../../scripts/break.js`]) {
    assert.ok(bash(command(script, 'id: x')), script);
    assert.ok(!bash(`${command(script, 'id: x')}\nrm -rf /`), script);
  }
});
