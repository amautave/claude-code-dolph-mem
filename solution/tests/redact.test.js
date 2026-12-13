'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { redact } = require('../scripts/lib/redact');
const { project, fake } = require('./helpers');

test('known token shapes are masked', (t) => {
  const root = project(t);
  for (const name of ['github', 'openai', 'aws', 'npm', 'slack', 'pem', 'bearer']) {
    const out = redact(`use ${fake[name]} here`, root);
    assert.ok(out.includes('[redacted]'), name);
    assert.ok(!out.includes(fake[name].slice(-12)), name);
  }
});

test('URL credentials are masked, scheme and host kept', (t) => {
  const out = redact(fake.url('hunter2pass'), project(t));
  assert.ok(!out.includes('hunter2pass'));
  assert.ok(out.startsWith('postgres://') && out.endsWith('@db:5432/x'));
});

test('secret-named assignments keep the name only', (t) => {
  const root = project(t);
  assert.strictEqual(redact('STRIPE_SECRET_KEY=abc123xyz789', root), 'STRIPE_SECRET_KEY=[redacted]');
  assert.strictEqual(redact('password: "s3cret pass"', root), 'password: "[redacted]"');
  assert.strictEqual(redact('{"apiKey": "abc123"}', root), '{"apiKey": "[redacted]"}');
  assert.strictEqual(redact('{"rotate-keys": 3, "tokens": {}}', root), '{"rotate-keys": 3, "tokens": {}}');
  assert.strictEqual(redact('DB_PASSWORD=12345678', root), 'DB_PASSWORD=[redacted]');
});

test('.env values are masked wherever they appear', (t) => {
  const root = project(t, {
    '.env': 'export DB_HOST_PASS=correcthorse # local\nQUOTED="two words here"\nDEBUG=1\n',
    '.env.local': "OTHER='batterystaple'\n",
    '.env.example': 'API_HINT=changeme123\n',
  });
  const out = redact('correcthorse, two words here, batterystaple, 1, changeme123', root);
  assert.strictEqual(out, '[redacted], [redacted], [redacted], 1, changeme123');
});

test('a .env folder (virtualenv) is ignored', (t) => {
  const root = project(t, { '.env/pyvenv.cfg': 'home = /usr/bin\n' });
  assert.strictEqual(redact('plain', root), 'plain');
});

test('an unreadable .env throws', (t) => {
  const root = project(t);
  fs.symlinkSync(path.join(root, 'missing'), path.join(root, '.env'));
  assert.throws(() => redact('anything', root));
});
