'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');

// A throwaway project, removed after the test. `files` maps relative path to content.
function project(t, files = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dolph-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  for (const [rel, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    fs.writeFileSync(path.join(root, rel), content);
  }
  return root;
}

const read = (root, rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const exists = (root, rel) => fs.existsSync(path.join(root, rel));

// Fake secrets are assembled at run time, so ./check doesn't flag this repo.
const fake = {
  github: 'gh' + 'p_' + 'a1B2'.repeat(9),
  openai: 's' + 'k-' + 'Ab12'.repeat(8),
  aws: 'AK' + 'IA' + 'ABCDEFGH12345678',
  npm: 'np' + 'm_' + 'x9'.repeat(18),
  slack: 'xo' + 'xb-' + '1234567890-abcdef',
  pem: ['-----BEGIN RSA ', 'PRIVATE KEY-----\nMIIEowIBAAKC\n-----END RSA ', 'PRIVATE KEY-----'].join(''),
  url: (password) => `postgres://app:${password}` + '@db:5432/x',
  bearer: 'Bear' + 'er ' + 'abcdef123456'.repeat(2),
  huggingface: 'h' + 'f_' + 'aB3d'.repeat(9),
  gitlab: 'gl' + 'pat-' + 'aB3d'.repeat(5),
  sendgrid: 'S' + 'G.' + 'aB3d'.repeat(5) + '.' + 'eF6g'.repeat(10),
  digitalocean: 'do' + 'p_v1_' + 'ab12'.repeat(16),
  shopify: 'shp' + 'at_' + 'ab12'.repeat(8),
  google: 'ya' + '29.' + 'aB3d'.repeat(8),
  twilio: 'S' + 'K' + 'ab12'.repeat(8),
  basic: 'dXNlcjpw' + 'YXNzd29yZA==',
};

module.exports = { project, read, exists, fake };
