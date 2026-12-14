'use strict';
const fs = require('fs');
const path = require('path');

const MASK = '[redacted]';
const MIN_ENV_VALUE = 6;
const ENV_DEPTH = 3;
const ENV_FOLDERS = 2000; // so a huge tree can't run past the hook timeout
// Dependency and build folders. Folders starting with a dot are skipped too.
const SKIP = new Set(['node_modules', 'vendor', 'dist', 'build', 'target', 'venv', '__pycache__', 'coverage']);

const TOKENS = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g,
  /\bsk-[A-Za-z0-9_-]{16,}/g,
  /\b[rs]k_(?:live|test)_[A-Za-z0-9]{16,}/g,
  /\bgh[pousr]_[A-Za-z0-9]{20,}/g,
  /\bgithub_pat_[A-Za-z0-9_]{20,}/g,
  /\bnpm_[A-Za-z0-9]{20,}/g,
  /\b(?:AKIA|ASIA)[0-9A-Z]{16}/g,
  /\bAIza[0-9A-Za-z_-]{30,}/g,
  /\bxox[abprs]-[A-Za-z0-9-]{10,}/g,
  /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g,
  /\bhf_[A-Za-z0-9]{30,}/g,
  /\bglpat-[A-Za-z0-9_-]{20,}/g,
  /\bSG\.[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}/g,
  /\bdop_v1_[a-f0-9]{64}/g,
  /\bshp(?:at|ss|ca|pa)_[a-fA-F0-9]{32}/g,
  /\bya29\.[A-Za-z0-9_-]{20,}/g,
  /\bSK[0-9a-fA-F]{32}\b/g,
];
// Only after `Authorization`: "basic" alone is plain English.
const BASIC = /\b(authorization["']?[ \t]*[:=][ \t]*["']?basic[ \t]+)[A-Za-z0-9+/_=-]{8,}/gi;
const BEARER = /\b(bearer\s+)[A-Za-z0-9._~+/=-]{16,}/gi;
const URL_CREDENTIALS = /\b([a-z][a-z0-9+.-]*:\/\/)[^/\s:@]*:[^/\s]+@/gi;
// NAME=value / NAME: value, where NAME looks secret. Groups: name, its closing quote, separator, value.
const ASSIGNMENT =
  /([A-Za-z0-9_-]*(?:KEY|TOKEN|SECRET|PASSWORD|PASSWD|CREDENTIAL)[A-Za-z0-9_-]*)(["']?)([ \t]*[=:][ \t]*)(\\"(?:(?!\\")[^"\n])*\\"|"[^"\n]*"|'[^'\n]*'|(?:[^\s"'\\]|\\(?!["']))+)/gi;

const ENV_FILE = /^\.env(\..+)?$/;
const ENV_TEMPLATE = /\.(example|sample|template)$/;
const ENV_LINE =
  /^[ \t]*(?:export[ \t]+)?[\w.-]+[ \t]*=[ \t]*(?:"((?:\\[\s\S]|[^"\\])*)"|'([^']*)'|([^\r\n]*))/gm;

// The .env files in the root and up to ENV_DEPTH folders below. Symlinked folders are not followed.
function envFiles(root) {
  const files = [];
  const folders = [[root, 0]];
  for (let i = 0; i < folders.length && i < ENV_FOLDERS; i++) {
    const [dir, depth] = folders[i];
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch (err) {
      if (dir === root) throw err;
      continue;
    }
    for (const entry of entries) {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (depth < ENV_DEPTH && !entry.name.startsWith('.') && !SKIP.has(entry.name)) folders.push([file, depth + 1]);
      } else if (ENV_FILE.test(entry.name) && !ENV_TEMPLATE.test(entry.name)) {
        files.push(file);
      }
    }
  }
  return files;
}

// Values from those files, longest first. Held in memory only. Throws if one can't be read.
function envValues(root) {
  const values = new Set();
  for (const file of envFiles(root)) {
    if (fs.statSync(file).isDirectory()) continue; // a link to a virtualenv called .env
    for (const [, double, single, bare] of fs.readFileSync(file, 'utf8').matchAll(ENV_LINE)) {
      const found =
        double !== undefined ? [double, double.replace(/\\n/g, '\n').replace(/\\(["\\])/g, '$1')]
        : single !== undefined ? [single]
        : [bare.trim(), bare.replace(/\s+#.*$/, '').trim()];
      for (const value of found) {
        if (value.length < MIN_ENV_VALUE) continue;
        values.add(value);
        values.add(JSON.stringify(value).slice(1, -1)); // as it looks once serialised
      }
    }
  }
  return [...values].sort((a, b) => b.length - a.length);
}

function maskAssignment(match, name, quote, separator, value) {
  if (value.startsWith(MASK)) return match;
  const q = /^(\\"|["'])?/.exec(value)[0]; // \" is a quote inside a JSON string
  // `"tokens": 3` or `"keys": {` in our JSON state is structure, not a secret.
  if (quote && !q && /^(?:[{[]|-?\d+[,}\]]*$|(?:true|false|null)\b)/.test(value)) return match;
  return `${name}${quote}${separator}${q}${MASK}${q}`;
}

function redactor(root) {
  const values = envValues(root);
  return (text) => {
    let out = String(text);
    for (const value of values) out = out.split(value).join(MASK);
    for (const pattern of TOKENS) out = out.replace(pattern, MASK);
    return out
      .replace(BEARER, `$1${MASK}`)
      .replace(BASIC, `$1${MASK}`)
      .replace(URL_CREDENTIALS, `$1${MASK}@`)
      .replace(ASSIGNMENT, maskAssignment);
  };
}

const redact = (text, root) => redactor(root)(text);

module.exports = { redact, redactor, MASK };
