# Tasks

## 1. Redactor: nested `.env` and wider token set

- [x] 1.1 In `solution/scripts/lib/redact.js`: replace the root-only `.env` read with the breadth-first walk from design.md (depth 3, real directories only, skip list, dot folders skipped, 2,000-folder cap, unreadable folders skipped, unreadable `.env` file throws); verify in `solution/tests/redact.test.js` (value in `apps/api/.env.local` masked; `node_modules/pkg/.env` and `.venv/.env` values kept; a `.env` 4 folders down kept; a symlinked folder not followed; an unreadable nested `.env` throws; root-level tests still pass)
- [x] 1.2 Add the new shapes to `TOKENS` and the `Authorization: Basic` mask; add matching fakes to `solution/tests/helpers.js`, assembled at run time; verify in `solution/tests/redact.test.js` (each new shape masked, `Basic` kept; a 40-hex commit id, `skip-flaky-tests` and `SKU1234` unchanged) and that `./check` reports no secret in the repo

## 2. Sweep of stored files

- [x] 2.1 In `solution/scripts/lib/write.js`: split `allowed` into a non-throwing `isMemoryPath(root, rel)` (lexical fallback for unresolvable paths) and the throwing check; verify `solution/tests/write.test.js` still passes and add cases for `isMemoryPath` (rule folders, retired, `.dolph/`, `CLAUDE.md` true; `.claude/settings.json`, `src/x.js`, `../` escapes false)
- [x] 2.2 Write `solution/scripts/lib/sweep.js` (`sweep(root)` returns the count of rewritten files): rule files in the three folders parsed and cleaned field by field, unparsable ones redacted as text, a secret id moved to a fresh id, state compared and rewritten only on change, CLAUDE.md block lines cleaned through `writeBlock`, nothing touched when the redactor cannot be built; verify in new `solution/tests/sweep.test.js` (hand-written `ghp_` token in a rule file cleaned, rest unchanged; `.env` value added after save cleaned; clean files keep their mtime and count is 0; unparsable file cleaned as text; secret in file name moved, old file gone; user CLAUDE.md line with `API_KEY=x123456` byte-identical while a block line is cleaned; unreadable `.env` changes nothing and throws)

## 3. Hooks

- [x] 3.1 In `solution/scripts/hook.js`: SessionStart runs the sweep first and adds `dolph-mem: cleaned secrets from N stored files.` when N > 0; Stop runs the sweep first in its own `try`; verify in `solution/tests/hook.test.js` (SessionStart context reports 2 cleaned files and holds no secret; Stop cleans a hand-written token; Stop still returns its lesson block when the sweep throws)
- [x] 3.2 Add the edit guard to PreToolUse after `approves` (Write `content`, Edit `new_string`, MultiEdit `edits[].new_string`, NotebookEdit `new_source`; memory paths via `isMemoryPath`; deny when the redactor changes any text or cannot be built); verify in `solution/tests/hook.test.js` (Write of an `sk-` key to `.claude/rules/dolph/x.md` denied, reason holds no part of the key and names remember; clean Edit there not denied by the guard; Write of the key to `src/config.js` not denied by the guard; MultiEdit with one secret edit denied)
- [x] 3.3 Redact every string of the hook output with a `JSON.stringify` replacer; if the redactor cannot be built print no context and send only a fixed deny; list rules as `id — text`; verify in `solution/tests/hook.test.js` (a rule file holding a `.env` value shown on a matching prompt arrives as `[redacted]`; unreadable `.env` gives exit 0 and empty stdout; self-approval output unchanged)

## 4. Canary test

- [x] 4.1 Write `solution/tests/canary.test.js` as in design.md: plant distinct secrets in root and nested `.env` files and in prompts, commands, errors, tool input and rule fields; drive all six hook events and the remember, break, retire and tidy commands; write one rule file by hand and run Stop; scan every file under the project except `.env*` and every captured stdout; verify the test passes and fails when the Stop sweep is disabled

## 5. Integration

- [x] 5.1 Run `node --test solution/tests/*.test.js`; verify all pass, including `guards.test.js` (`sweep.js` writes only through `write.js`, no network modules)
- [x] 5.2 Under `./try-plugin` on a separate git project with `apps/api/.env` holding `SERVICE_PASS=<value>`: ask Claude to remember a rule mentioning that value and a `ghp_` token; verify the rule file holds `[redacted]` for both; ask Claude to write a token straight into `.claude/rules/dolph/` with the Write tool and verify the call is denied
- [x] 5.3 In the same project, add a token to a rule file with a Bash `echo >>`; verify that after the turn ends the file holds `[redacted]`, and that the next session start reports the cleaned count only when something was cleaned
- [x] 5.4 Run `./check`; verify no secret is flagged and no new FAIL appears
