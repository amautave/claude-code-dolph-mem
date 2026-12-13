# Tasks

## 1. Scaffold and hook wiring

- [x] 1.1 Create `solution/hooks/hooks.json` registering SessionStart, UserPromptSubmit, PreToolUse, PostToolUse and Stop to `node "${CLAUDE_PLUGIN_ROOT}/scripts/hook.js" <Event>` with a 10 s timeout; update the `plugin.json` description; verify `claude plugin validate solution` passes
- [x] 1.2 Write `solution/scripts/hook.js` (read stdin, dispatch by event to an empty handler map, fail open, stderr debug only with `DOLPH_DEBUG=1`) and `tests/hook.test.js`; verify `node --test solution/tests/*.test.js` passes for garbage stdin, empty stdin and a valid payload per event (exit 0, empty stdout)
- [x] 1.3 Verify the `dolph:` frontmatter assumption: in a scratch project add `.claude/rules/dolph/probe.md` with `paths:` + `dolph:` frontmatter, run `./try-plugin` there, and confirm Claude sees the rule only when reading a matching file; record the result in design.md (switch to the body-comment fallback if it fails)

## 2. Single redacting write path

- [x] 2.1 Write `scripts/lib/project.js` (root from `CLAUDE_PROJECT_DIR`, then input `cwd`, then `process.cwd()`); verify by a test for the env-wins scenario
- [x] 2.2 Write `scripts/lib/redact.js` (`.env*` values ≥ 6 chars, token-shape regexes, secret-named assignments; throws on unreadable `.env`); verify with `tests/redact.test.js` covering every secret-redaction scenario
- [x] 2.3 Write `scripts/lib/write.js` (`safeWrite`, `safeRemove`: allowlist with realpath check, redact, tmp + rename); verify with `tests/write.test.js` for path escape (`..` and symlink), redaction applied, and no write when redaction throws
- [x] 2.4 Add `tests/guards.test.js`: only `lib/write.js` contains file-write calls, and no script uses `http`, `https`, `net`, `dgram` or `fetch(`; verify it passes and fails when a stray `fs.writeFileSync` is added temporarily

## 3. Memory store

- [x] 3.1 Write `scripts/lib/rules.js` (serialize, parse, `save` with id slug and clash suffix, `list` skipping broken files, `remove`); verify with `tests/rules.test.js` for round trip, no-`paths` rule, id clash, remove by id and broken file skipped
- [x] 3.2 Write `scripts/lib/claudemd.js` (`writeBlock`, `readBlock`; throws on a lone marker); verify with `tests/claudemd.test.js` that text outside the block stays byte-identical in the append, replace and no-file cases
- [x] 3.3 Write `scripts/lib/state.js` (`read` returns `{}` on missing/corrupt, `write` creates `.dolph/.gitignore` = `*`); verify with `tests/state.test.js`, including a temp git repo where `git status --porcelain` does not list `.dolph/`

## 4. Integration

- [x] 4.1 Run `./try-plugin` on a separate project: start a session, send a prompt, let a tool run; verify with `claude --debug` that all five hooks fire with no user-visible error, and that the plugin wrote nothing in that project (`git status` clean)
- [x] 4.2 Run `node --test solution/tests/*.test.js` and `./check`; verify all tests pass and `./check` shows no FAIL for the plugin, secrets or work log checks (README FAIL is expected until change 9)
