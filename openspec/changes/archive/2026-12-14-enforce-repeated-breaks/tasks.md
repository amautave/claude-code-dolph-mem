# Tasks

## 1. Forbid field in the store

- [x] 1.1 In `solution/scripts/lib/rules.js`: add `forbid` to `FIELDS`; add `forbidOf(forbid)` returning `{ kind: 'bash', pattern }` (case-insensitive regex) or `{ kind: 'edit', glob }`, or null; in `save`, refuse an unusable `forbid` and `enforce: block` without `forbid`; `forbid` does not change the folder; verify in `solution/tests/rules.test.js` (round trip with every field including `forbid`; `bash: npm (test`, `prompt: npm` and `edit: ` refused with no file; `block` without `forbid` refused; `paths` plus `forbid` saved in `.claude/rules/dolph/`; `match` plus `forbid` saved in `.claude/dolph/rules/`; a `ghp_` token in `forbid` stored as `[redacted]`)

## 2. Break counter and escalation

- [x] 2.1 Write `solution/scripts/lib/enforce.js`: `BLOCK_AFTER = 2`; `forCall(rules, root, tool, args)` (Bash command against `bash:` forbids, file of `Edit`/`Write`/`MultiEdit`/`NotebookEdit` against `edit:` globs using `recall.globRegExp`, nothing for other tools); `count(root, rule)` (adds one to `state.breaks[id]` with today's UTC date, ignores ids no longer active, escalates at 2 by saving the rule with `enforce: 'block'`, returns `{ count, blocked }`, keeps the count when the save throws); `reset(root, id)`; `blockReason(rules)` and `warning(rule, count)` texts; verify in `solution/tests/enforce.test.js` (`cd web && npm test` matches `bash: \bnpm test\b`, `pnpm test` does not; `Write src/gen/api.ts` matches `edit: src/gen/**`, `Read` of it does not; first count gives 1 and keeps `remind`; second gives 2 and the file holds `enforce: "block"` with text, why and scope unchanged; a refused write keeps count 2 and returns not blocked; state holds only ids, counts and dates; reset removes the id)

## 3. PreToolUse

- [x] 3.1 In `solution/scripts/hook.js` PreToolUse, after `approves`: blocked forbid matches deny with the block reason (no state read); shown `remind` matches count a break, denying on escalation and adding the warning otherwise; unseen `remind` matches join scoped recall's `found` so they are held once; verify in `solution/tests/hook.test.js` (unseen rule held once, count 0; retry counts 1, call allowed with `1 of 2` in context; next break denied with `blocked` and file escalated; blocked rule denied in a new session id, on retry, and with no `session_id`; project-wide forbid rule counts on the first attempt after SessionStart; no `session_id` counts nothing; `pnpm test` gets no decision; a state write failure gives exit 0 and no deny for a `remind` rule; the deny reason holds no text of the command)
- [x] 3.2 Check `solution/tests/failures.test.js`: a block deny and a forbid hold are not logged as failures (the hold uses `recall.HELD`; add `HELD` or a skip for the block reason if needed); verify the test passes

## 4. Commands, nudge, index

- [x] 4.1 Write `solution/scripts/break.js` (`id:` on stdin via `parseFields`, unknown id fails with exit 1 and nothing written, already blocked prints so without counting, otherwise `enforce.count` and the three outputs from design.md); extend `SCRIPTS` in `solution/scripts/lib/approve.js` to `break`; verify in `solution/tests/break.test.js` (once prints `1 of 2`; twice with `forbid` prints blocked and escalates; twice without `forbid` prints the ask for a forbid and stays `remind`; unknown id exits 1 and state is unchanged) and `solution/tests/approve.test.js` (break heredoc approved in both path spellings; text after `DOLPH` not approved)
- [x] 4.2 In `solution/scripts/remember.js`: read `forbid` and `enforce`; a save by `id` without `enforce` keeps the rule's current `enforce`; `enforce: remind` calls `enforce.reset`; verify in `solution/tests/remember.test.js` (forbid and enforce read back; `block` without forbid refused with nothing written; rewording a blocked rule by id keeps `block`; `enforce: remind` by id lowers it and clears the count)
- [x] 4.3 In `solution/scripts/lib/capture.js`: `looksLikeBreak` and `BREAK_NUDGE`; the blocked list in `indexText`; wire the nudge into UserPromptSubmit in `hook.js`; verify in `solution/tests/capture.test.js` and `hook.test.js` (`you ran npm test again, I told you to use pnpm` nudges; `run the tests again please` does not; a `/`-prefixed prompt does not; index lists a blocked rule's id and forbid; no file changes on a prompt)

## 5. Skill

- [x] 5.1 In `solution/skills/remember/SKILL.md`: when to set `forbid` (`bash:` with `\b`, must not match what works; `edit:` glob), `enforce: block` only when the user asks for a hard block, keep `enforce: block` when updating a blocked rule; lessons get a `bash:` forbid on the failing command; a "When the user says a rule was broken" section (save the rule first if it is not saved, then run `break.js` in the heredoc shape; when it asks for a forbid, ask the user; lift a block only when the user asks, by `id` with `enforce: remind`); verify `claude plugin validate solution` reports no errors

## 6. Integration

- [x] 6.1 Run `node --test solution/tests/*.test.js`; verify all pass, including `guards.test.js` (no write outside `lib/write.js`, no network modules)
- [x] 6.2 Under `./try-plugin` on a separate git project with a `package.json` test script: save "run tests with pnpm, not npm" with a `forbid`; in session 1 ask Claude to run the tests with npm; verify the first attempt is held, a second `npm test` in that context counts break 1 and runs with the warning, and no permission was asked
- [x] 6.3 In session 2 ask again for `npm test`; verify the call is denied as blocked, `.claude/rules/dolph/<id>.md` holds `enforce: "block"`, Claude switches to `pnpm test` or asks; in session 3 verify the index lists the blocked rule and `npm test` is denied before it runs
- [x] 6.4 Reported break: say "never edit src/gen by hand", then after Claude edits it anyway say "you edited src/gen again, I told you not to"; verify the nudge fires, Claude records a break without a permission prompt, and a second report blocks `Edit` in `src/gen/`
- [x] 6.5 Lift: ask Claude to allow npm again; verify it saves by id with `enforce: remind`, the count is cleared, and `npm test` is no longer denied. Then verify `git status` in the test project shows only rule files, no `.dolph/` content, and `.dolph/state.json` holds no command text
- [x] 6.6 Update the `Memory design` lines in `openspec/config.yaml` context with `forbid`, the threshold of 2 and the block living in the rule file; run `./check`; verify no FAIL except the README one expected until change 9

## Workflow follow-up

- Archive the change after review.
