# Tasks

## 1. Before coding

- [x] 1.1 Archive `capture-decisions` (`openspec archive capture-decisions`) so the `decision-capture` delta in this change has a main spec to modify; verify `openspec validate scoped-recall --strict` passes with no archive warning
- [x] 1.2 Spike under `./try-plugin` with a throwaway hook output: confirm a PreToolUse `permissionDecision: "deny"` reason reaches Claude, that Claude retries, and that `session_id` and SessionStart `source` (`compact`, `clear`) arrive as design.md says; record the result in design.md, and stop and revise the design if any of them differs

## 2. Store: second folder and match

- [x] 2.1 Allow `.claude/dolph/rules/` in `solution/scripts/lib/write.js`; verify in `solution/tests/write.test.js` that `.claude/dolph/rules/x.md` is written and `.claude/dolph/x.md` and `..` escapes are refused
- [x] 2.2 In `solution/scripts/lib/rules.js`, add the two folders, `match` validation (kind, compiles, not with `paths`), a free id across both folders, removing the other copy on an update by id, `list` over both with `dir`, and `remove` over both; verify with `solution/tests/rules.test.js` (match folder, clash across folders, update moves folder, mixed list, remove a match rule, bad pattern and both scopes refused with no file change)
- [x] 2.3 Accept `match` in `solution/scripts/remember.js` and print the right folder in its output; verify in `solution/tests/remember.test.js` that a `match: prompt: migration` save lands in `.claude/dolph/rules/` and that `paths`+`match` exits non-zero with no file

## 3. Recall logic

- [x] 3.1 Write `solution/scripts/lib/recall.js`: `globRegExp`, path, prompt and bash matchers, the rule key (id + 8-hex sha1 of text), the `seen` filter, the format with a 5-rule cap, and `seen` read/reset/add with pruning to 20 sessions through `lib/state.js`; verify with `solution/tests/recall.test.js` (glob `**`, `*`, braces, outside root; prompt/bash match case-insensitive; broken match skipped; changed text counts as new; pruning keeps the 20 newest; 7 matches show 5 and name 2)

## 4. Hooks

- [x] 4.1 SessionStart in `solution/scripts/hook.js`: reset `seen[session_id]` to the current project-wide rule keys on every source; extend `indexText` in `lib/capture.js` with the task and moment section; verify in `solution/tests/capture.test.js` (index lists `bash: git push` rule) and `solution/tests/hook.test.js` (compact source resets seen)
- [x] 4.2 UserPromptSubmit: add matching `prompt:` rules and unseen project-wide rules to context, next to the decision nudge, and mark them seen; verify in `hook.test.js` (matching prompt shows rule; unrelated prompt does not; second matching prompt does not repeat; rule saved after SessionStart shows on the next prompt; rule present at start never shows)
- [x] 4.3 PreToolUse: keep the remember approval first; `Read` gives context; `Edit`/`Write`/`MultiEdit`/`NotebookEdit` and `Bash` get a hold-once deny; no `session_id` gives context and never denies; mark seen before denying; verify in `hook.test.js` (first edit denied with rule text, retry with same session passes, read-then-edit passes, `git push` held once, no session id gives no deny, read-only `.dolph/` gives no deny and exit 0, a call out of scope gives empty stdout)
- [x] 4.4 Run `node --test solution/tests/*.test.js`; verify all pass, including `guards.test.js` (no write outside `lib/write.js`, no network)
- [x] 4.5 Track shown rules per context: `session_id` for the main conversation, `session_id/agent_id` for a subagent, pruned by session; verify in `hook.test.js` (main and subagent are each held once) and `recall.test.js` (subagent entries do not count against the 20 sessions)

## 5. Skill

- [x] 5.1 Update `solution/skills/remember/SKILL.md` step 4 and the field list with `paths` vs `match: prompt:` vs `match: bash:` (never both), with one example each; verify `claude plugin validate solution` reports no errors

## 6. Integration under ./try-plugin (separate git project)

- [x] 6.1 Same session: save a folder rule (`never edit src/legacy, it is frozen until the rewrite`), a task rule (`when writing migrations, make them reversible`) and a moment rule (`before any git push, run npm test`); verify each file lands in the right folder with the right scope, then that an edit in `src/legacy` is held once with the rule text, a migration prompt shows the task rule, and `git push` is held once and Claude runs `npm test` before retrying
- [x] 6.2 Same session after `/compact`: work in each scope again; verify each rule reaches Claude again before it acts, and note in design.md which rules native loading kept after compact
- [x] 6.3 After `/clear`: repeat 6.2; verify the same, and note the result in design.md
- [x] 6.4 Next session: start a new session in the project; verify the index lists all three rules, project-wide rules are in context from the start, and each scoped rule reaches Claude before it acts; also check in `-p` (headless) mode that a hold does not end the run
- [x] 6.5 Verify `git status` in the test project shows `.claude/dolph/rules/` as tracked-able files and no `.dolph/`, and that `.dolph/state.json` holds only session ids and rule keys (no prompt or command text)
- [x] 6.6 Update the `Memory design` lines in `openspec/config.yaml` context with the second rule folder and the `match` format; then run `node --test solution/tests/*.test.js` and `./check`; verify all tests pass and `./check` shows no FAIL except the README one expected until change 9
- [x] 6.7 Under `./try-plugin`, hit a `bash:` rule in the main conversation and then in a subagent; verify the subagent is held too and `state.json` has a separate `session_id/agent_id` entry

## Workflow follow-up

- Archive the change after review.
