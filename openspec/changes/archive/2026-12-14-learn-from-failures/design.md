# Design

## Context

`hook.js` already sends every event to one handler table. PostToolUse and Stop are registered but empty. `lib/state.js` writes `.dolph/state.json` through `safeWrite`, and redacts every string value before JSON escaping. Scoped recall (change 3) already holds a Bash command once when it matches a rule's `bash:` pattern, once per context, keyed by `session_id` plus `agent_id`. So a lesson only has to be saved as a `bash:` rule, and the next session gets it before the same command runs. Claude Code 2.1.346 has a `PostToolUseFailure` event and passes `stop_hook_active` to Stop hooks (both strings are in the binary). Their fields are recorded under Risks.

## Goals / Non-Goals

**Goals:**
- Notice a Bash failure followed by a related success, with no model call.
- Make Claude write the lesson in the session, through the existing `remember` skill and save command. There is no second write path.
- Never loop at Stop, and never block for a failure that has no fix.

**Non-Goals:**
- Judging in code whether a pair is worth a lesson. Claude decides, and the prompt tells it to skip typos.
- `SubagentStop`. Pairs found in a subagent are offered at the main conversation's next Stop.

## Decisions

**1. Failure source: `PostToolUseFailure` only.** The spike (task 1.1) showed that a non-zero Bash exit fires `PostToolUseFailure` and never `PostToolUse`, and that `PostToolUse`'s `tool_response` carries no exit code. So there is no fallback. The handler reads `error` and skips the call when `is_interrupt` is true. Success comes only from `PostToolUse` on Bash, and not from a background call (`run_in_background`), which has not finished yet. Considered: only parsing `PostToolUse` output. That misses every failure.

**2. Pairing by shared word, in the same context.** A failure stays open until a later successful Bash command in the same context (`recall.contextOf`) shares a "word" with it. A word is a token of 3 or more characters from the command, split on whitespace and shell operators. Flags (`-x`, `--x`), `sudo`, `cd`, `env`, `time` and `VAR=value` prefixes do not count. Successful commands that ran in between, up to 3, are kept as `between`. This catches both kinds of fix: a different tool (`npm test` then `pnpm test`, sharing `test`) and a missing first step (`make db`, then `npm test` again). Considered:
- Exact program plus subcommand. This misses `npm` → `pnpm`.
- Pairing with any later success. Every turn with a failure would then block at Stop.
- An edit-distance threshold. Harder to explain, and no better on the two main cases.
A typo fix (`npm tset` then `npm test`) is paired too. The prompt tells Claude to ignore those.

**2a. A command that only looks is never a fix.** `grep test package.json` after a failed `npm test` shares a word and passes, and would take the place of the real fix. So a command whose parts all only look (`grep`, `rg`, `test`, `[`, `diff`, `cmp`, `which`, `pgrep`, `command -v`, `git diff --quiet`, `cat`, `ls`, `head`, `tail`, `find`, `echo`), and the plugin's own scripts, never fix a failure. They can appear in `between`, except the own scripts.

**2b. A plain retry closes the failure.** If the success is the same command (after trimming whitespace) and no successful command ran in between, nothing was learned: the cause was flaky (network, a timing test). The entry gets `retried: true`, is no longer open, and is never offered. With commands in between, the same command passing is a fix, and `between` holds the step that made it work. Considered: offering retries so Claude can save "this test is flaky". Rejected, because a flaky test is a fact about the test, not about how to run the project, and it would add a Stop turn on every network blip.

**3. Log shape in `state.json`.** The log is a `failures` array, oldest first, max 50 entries:
`{ context, at, command, error, fix?, between?, retried?, offered? }`. An entry is open while it has neither `fix` nor `retried`.
- `command`, `error`, `fix` and each `between` entry are cut to 300 characters.
- `error` is the first 300 characters of the error text, with whitespace collapsed.
- `at` is an ISO time.
- Only open failures are scanned on success. Pairing marks the newest open failure that matches, and any older open ones with the same command.
The log stays local: `.dolph/` is gitignored. Recall's `seen` rule ("never prompt or command text") covers only `seen`. The failure log needs the command text to be useful, so it holds it redacted.

**4. Secrets.** Every string goes through `state.write`, which runs `redactor(root)` on each string value before `JSON.stringify` escapes it. That covers token shapes, `NAME=value` assignments, bearer headers, URL credentials and the project's `.env` values. The text is redacted before it is cut, because a cut could leave half a secret that no pattern matches any more. Lessons are saved by `remember.js` → `rules.save`, which is already redacted. The Stop reason itself is not persisted. It is built from the stored entries, which are redacted.

**5. Stop blocks once, through the `seen`-style write-then-verify.** At Stop:
- If `stop_hook_active` is true, do nothing.
- Otherwise collect the session's fixed, not yet offered entries (main context and its subagents, by session prefix).
- Set `offered: true` on them, write the state, read it back, and block only if the marks stuck. This is the same reasoning as `recall.store`: a hold that is not remembered would repeat forever.
- The output is top-level `{ decision: "block", reason }`. `hook.js` gets a small change: a handler can return `{ top: {...} }` to print fields outside `hookSpecificOutput`.

**6. Lesson prompt wording.** The reason lists up to 5 pairs as `` `npm test` failed (`Missing script: "test"`), then `pnpm test` worked (after: `make db`) ``. It asks Claude to save one lesson per pair that reveals how the project works, with the `dolph-mem:remember` skill, as a `bash:` rule on the failing command, with `said_by: learned`. Typos and one-off slips get nothing. When a pair's command matches an existing rule's `bash:` pattern (`recall.forText`), the reason names that rule's id and says to update it by id. The remember skill and its save command are already approved without a permission prompt (`approve.js`), so the extra turn needs no clicks.

**7. Filters.** Skip:
- calls with `is_interrupt`;
- commands whose first program (after `sudo`/`env`/`VAR=` prefixes) is `grep`, `egrep`, `fgrep`, `rg`, `test`, `[`, `diff`, `cmp`, `which`, `pgrep`;
- commands starting with `command -v`, or containing `git diff --quiet` or `git diff --exit-code`;
- the plugin's own script commands (`approve.js` `isOwnCommand`);
- errors that contain `dolph-mem: held once`, the prefix of scoped recall's PreToolUse deny reason. If Claude Code reports a hook deny to `PostToolUseFailure`, the held call and its retry would otherwise look like a failure and its fix, and every rule hold would be offered back as a lesson. The prefix is a shared constant with `hook.js`, so a wording change cannot break the filter.
Task 1.1 confirmed that denied calls never reach Post hooks. The list is a plain array in `lib/failures.js`.

## Risks / Trade-offs

- [Hook fields change in a later Claude Code] → The handler reads them defensively and fails open.

Spike results (task 1.1, Claude Code 2.1.346, `./try-plugin`, a throwaway git project):

| Call | Events after PreToolUse |
|------|-------------------------|
| failing `npm test`, `bash -c "exit 3"`, `curl` to an unknown host | `PostToolUseFailure` only |
| passing `ls`, `grep` with no match | `PostToolUse` (`tool_response`: `stdout`, `stderr`, `interrupted`, sometimes `returnCodeInterpretation`; no exit code) |
| command denied by the user, or not approved in `-p` | none |
| command held by the plugin's PreToolUse deny | none |
| command interrupted with Esc | none |

- `PostToolUseFailure` has `error` (`"Exit code 1\n<output>"`, or only `"Exit code 3"` when there is no output), `is_interrupt`, `tool_input.command`, `session_id`, and in a subagent `agent_id` and `agent_type`.
- Stop has `stop_hook_active`. A top-level `{"decision":"block","reason":…}` makes Claude continue, and the next Stop has `stop_hook_active: true`.
- The held-once and `is_interrupt` filters are not needed by this version. They stay as a cheap guard.
- [An extra turn at Stop feels slow or noisy] → It happens at most once per new fixed pair, never for open failures, and never twice in a row.
- [The shared-word pairing links unrelated commands (`npm test` failed, `npm install x` worked)] → Claude sees both commands and decides. A wrong offer costs one short turn and saves nothing.
- [A flaky command that needs a real step between tries (`npm test` fails, `sleep 5`, `npm test` passes) is offered as a fix] → Claude sees the `between` commands and decides. Only a back-to-back retry is closed in code.
- [A long-running session fills the log with open failures] → The 50-entry cap, oldest dropped.
- [Claude saves a wrong lesson] → It is a normal rule: visible in `.claude/dolph/rules/`, can be retired with the retire skill, and change 6 will replace contradictions.

## Migration Plan

None. A missing `failures` key reads as an empty list. Rollback: remove the handlers. The extra key in `state.json` is ignored.
