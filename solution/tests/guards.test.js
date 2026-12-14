'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const SCRIPTS = path.join(__dirname, '..', 'scripts');
const sources = fs
  .readdirSync(SCRIPTS, { recursive: true })
  .filter((f) => f.endsWith('.js'))
  .map((f) => [f.split(path.sep).join('/'), fs.readFileSync(path.join(SCRIPTS, f), 'utf8')]);

const offenders = (pattern, except) => sources.filter(([f, src]) => f !== except && pattern.test(src)).map(([f]) => f);

test('only lib/write.js changes files', () => {
  const writes =
    /\b(?:fs|promises)\.(?:writeFile|appendFile|createWriteStream|rename|copyFile|truncate|unlink|rm|rmdir|cp|symlink|link|open|write|writev)(?:Sync)?\b/;
  assert.deepStrictEqual(offenders(writes, 'lib/write.js'), []);
  // Ways round the check above: pulling functions out of fs, or running a shell.
  assert.deepStrictEqual(offenders(/\}\s*=\s*require\(['"](?:node:)?fs/), []);
  // lib/git.js may run one program, git, to read local repository data.
  assert.deepStrictEqual(offenders(/child_process/, 'lib/git.js'), []);
  const [, git] = sources.find(([f]) => f === 'lib/git.js');
  assert.strictEqual(git.match(/\b(?:exec|execFile|spawn|fork)(?:Sync)?\(/g).length, 1);
  assert.match(git, /execFileSync\('git', \['-C', root, \.\.\.args\]/);
});

test('no script uses the network', () => {
  assert.deepStrictEqual(offenders(/require\(['"](node:)?(http|https|http2|net|dgram|tls)['"]\)|\bfetch\s*\(|WebSocket/), []);
});
