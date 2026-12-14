# Tasks

## 1. Before coding

- [x] 1.1 Spike under `./try-plugin` on a separate git project (see memory: not the scratchpad, not the home folder). Register a throwaway `PostToolUseFailure`, `PostToolUse` and `Stop` hook that appends its stdin to a file. Run a failing `npm test`, a passing `ls`, an interrupted `sleep 30`, a `grep` with no match, a command the user denies, and a command denied by a PreToolUse hook (the real plugin with a `bash:` rule). Record in design.md (Risks): which event fires for each call, whether either kind of deny reaches `PostToolUseFailure` and with which `error` text, the field names (`error`, `is_interrupt`, `tool_response`, `agent_id`, `stop_hook_active`), and that a top-level `{"decision":"block","reason":…}` from Stop makes Claude continue. Adjust Decisions 1 and 5 if they differ

## 2. Failure log and pairing

- [x] 2.1 Write `solution/scripts/lib/failures.js` with `skip(command)` (filters from design Decision 7, using `approve.js` for own scripts), `words(command)` (Decision 2) and `log(root, context, command, error)` (cut to 300 characters, cap 50, via `lib/state.js`). Verify in `solution/tests/failures.test.js`: `grep -r x src`, `[ -f a ]`, `sudo which node`, the plugin's own heredoc and an error containing the held-once prefix are skipped (move the prefix to a constant shared with `hook.js`, and check `hook.test.js` still passes); `npm test` is not; `words("FOO=1 sudo npm test --watch")` is `["npm", "test"]`; the 51st entry drops the oldest; a `ghp_` token in the command and a `.env` value in the error are stored as `[redacted]`
- [x] 2.2 Add `succeed(root, context, command)` to `lib/failures.js`. It marks open failures in the same context fixed when a word is shared, records `fix` and up to 3 `between` commands, closes a back-to-back identical retry as `retried` (design 2b), and writes nothing when no failure is open. Verify in `failures.test.js`: `npm test` → `pnpm test` is fixed; `npm test` → `make db` → `npm test` is fixed with `make db` in `between`; `npm install` → `npm install` is `retried`, not fixed, and a later `pnpm install` does not fix it; `npm test` → `ls src` stays open; a subagent failure is not fixed from the main context; a success with no open failure leaves `state.json` absent
- [x] 2.3 Add `lesson(root, session, rules)` to `lib/failures.js`. It collects the session's fixed, not offered pairs (main and subagents), marks them offered, verifies the write, and returns the reason text (max 5 pairs, existing `bash:` rule ids named via `recall.forText`), or nothing. Verify in `failures.test.js`: the reason names the failed command, the fix and `dolph-mem:remember`; a second call returns nothing; 7 pairs show 5; a pair matching rule `use-pnpm` names it with "update"; a `retried` entry returns nothing; an unwritable `.dolph/` returns nothing

## 3. Hooks

- [x] 3.1 Register `PostToolUseFailure` in `solution/hooks/hooks.json`. In `solution/scripts/hook.js`, add handlers: PostToolUseFailure (Bash, not interrupted → `log`), PostToolUse (Bash → `succeed`; the spike found no exit code there, so no `log`), and Stop (`stop_hook_active` → nothing, else `lesson` → top-level `decision: "block"`). Let a handler return top-level fields (design Decision 5). Verify in `solution/tests/hook.test.js`: a failure payload then a success payload then a Stop payload gives top-level `{"decision":"block"}` with no `hookSpecificOutput`; a second Stop is empty; `stop_hook_active: true` is empty; garbage input still exits 0 with empty stdout; `claude plugin validate solution` reports no errors
- [x] 3.2 Run `node --test solution/tests/*.test.js`. Verify everything passes, including `guards.test.js` (writes only through `lib/write.js`, no network modules)

## 4. Skill

- [x] 4.1 Add a short "Lessons from a failure" section to `solution/skills/remember/SKILL.md`: one imperative sentence on what works, a `why` naming the failed command, its error and the fix, `said_by: learned`, a `match: bash:` on the failing command, update by id when a rule already covers it, and skip typos and one-off slips. Verify that `claude plugin validate solution` reports no errors and that `remember.test.js` still passes

## 5. Integration under ./try-plugin (separate git project)

- [x] 5.1 Lesson saved: in a project with `pnpm-lock.yaml` and a `test` script, ask Claude to run the tests with `npm test` where that fails. Verify that after `pnpm test` succeeds, Claude saves a rule in `.claude/dolph/rules/` with a `bash:` match on `npm test`, `said_by: learned` and a why naming both commands, with no permission prompt, and that the Stop hook does not fire a second time
- [x] 5.2 Next session: start a new session and ask Claude to run the tests. Verify that `npm test` is held once with the lesson and Claude runs `pnpm test`
- [x] 5.3 Noise: `grep` with no match, a typo fix (`npm tset` → `npm test`), and a back-to-back retry of the same command. Verify that the first logs nothing, the second saves no rule, and the third gets no Stop prompt
- [x] 5.4 Held once: save a rule with `match: bash: git push` and ask Claude to push. Verify that after the hold and the retry the failure log has no `git push` entry and the Stop hook does not block
- [x] 5.5 Secrets: put `API_TOKEN=supersecret123` in the project's `.env`. Run a failing command that prints it, then fix it. Verify that `grep -r supersecret123 .dolph .claude` finds nothing and `git status` does not list `.dolph/`
- [x] 5.6 Update the `Memory design` lines in `openspec/config.yaml` context (`PostToolUseFailure` registered, the failure log shape, Stop blocks once). Then run `node --test solution/tests/*.test.js` and `./check`. Verify that all tests pass and `./check` shows no FAIL except the README one expected until change 9

## Workflow follow-up

- Archive the change after review.
