# failure-learning Specification

## Purpose

Turns a failed Bash command that Claude then works around into a saved lesson, so a later session does not fail the same way.

## Requirements

### Requirement: Failed Bash commands are logged
When a Bash command fails (a non-zero exit or an error reported by Claude Code), or its failure is hidden by a pipe, the plugin SHALL add an entry to the failure log in `.dolph/state.json` with the command, the start of the error output, the context (session id, plus agent id in a subagent) and the time.

#### Scenario: Failing test command
- **WHEN** Claude runs `npm test` in session `s1` and it exits with code 1 and error `Missing script: "test"`
- **THEN** the failure log holds an entry with command `npm test`, an error starting with `Missing script`, context `s1` and a time

#### Scenario: Successful command
- **WHEN** a Bash command exits 0, shows no hidden failure and no earlier failure is open in that context
- **THEN** the failure log does not change

### Requirement: Normal failures are not logged
The plugin SHALL NOT log a failure when the call was interrupted or denied, when the plugin's own scoped recall held it, when the command is one whose non-zero exit is a normal answer (`grep`, `rg`, `test`, `[`, `diff`, `cmp`, `which`, `command -v`, `git diff --quiet`), when every part of the command only looks, or when the command runs one of the plugin's own scripts.

#### Scenario: Held once by a rule
- **WHEN** the PreToolUse hook holds `git push` once because rule `test-before-push` matches, and Claude Code reports the held call as a failure
- **THEN** the failure log does not change

#### Scenario: Grep with no match
- **WHEN** `grep -r TODO src` exits 1
- **THEN** the failure log does not change

#### Scenario: Interrupted call
- **WHEN** the user interrupts a running Bash command
- **THEN** the failure log does not change

#### Scenario: Chain of reads
- **WHEN** `git ls-files && cat package.json && head src/*.js` exits 1
- **THEN** the failure log does not change

### Requirement: Failure log is redacted and bounded
Failure entries SHALL be written through the redacting write path. Each command and error text SHALL be redacted and then cut to 300 characters. The log SHALL keep at most 50 entries, dropping the oldest. If the state cannot be written, the hook SHALL fail open.

#### Scenario: Token in a failing command
- **WHEN** `curl -H "Authorization: Bearer <a 20-character token>" https://api.example.com` fails
- **THEN** the stored command holds `[redacted]` and not the token

#### Scenario: Env value in the error
- **WHEN** the project's `.env` has `DB_PASS=hunter2secret` and a failing command prints `hunter2secret` in its error
- **THEN** the stored error holds `[redacted]` and not `hunter2secret`

#### Scenario: Cap
- **WHEN** a 51st failure is logged
- **THEN** the log holds 50 entries and the oldest is gone

### Requirement: A related success fixes a failure
When a Bash command succeeds in the same context as an open failure and shares a word with the failed command (3 or more characters, not a flag, not a shell keyword such as `sudo` or `cd`, and not the folder given to `cd`), and the command does more than look, the plugin SHALL mark that failure fixed, with that command as the fix and up to 3 successful commands that ran between them.

#### Scenario: Different tool, same task
- **WHEN** `npm test` failed and `pnpm test` then succeeds in the same context
- **THEN** the failure is fixed with fix `pnpm test`

#### Scenario: Missing step first
- **WHEN** `npm test` failed, then `make db` and `npm test` succeed in the same context
- **THEN** the failure is fixed with fix `npm test` and `make db` among the commands between

#### Scenario: Unrelated success
- **WHEN** `npm test` failed and `ls src` then succeeds
- **THEN** the failure stays open

#### Scenario: Other context
- **WHEN** `npm test` failed in a subagent and `pnpm test` succeeds in the main conversation
- **THEN** the failure stays open

### Requirement: Looking is never a fix
A command that only looks (`grep`, `rg`, `test`, `[`, `diff`, `cmp`, `which`, `pgrep`, `command -v`, `git diff`, `git status`, `git log`, `git show`, `git ls-files`, `git branch` with no name, `cat`, `ls`, `head`, `tail`, `find`, `echo`) and the plugin's own scripts SHALL NOT fix a failure. A command run in the background SHALL NOT count as a success.

#### Scenario: Looking is not fixing
- **WHEN** `npm test` failed and `grep test package.json` then succeeds
- **THEN** the failure stays open, and a later `pnpm test` can still fix it

#### Scenario: Git read is not fixing
- **WHEN** `git push` failed and `git branch -a && git log --oneline` then succeeds
- **THEN** the failure stays open

### Requirement: A plain retry is not a fix
When the same command that failed succeeds in the same context with no successful command between them, the plugin SHALL close the failure as a retry. A closed retry SHALL NOT be fixed by a later command and SHALL NOT be offered at Stop.

#### Scenario: Flaky command
- **WHEN** `npm install` failed with `ETIMEDOUT` and `npm install` then succeeds as the next command in the same context
- **THEN** the failure is closed as a retry, and the Stop hook does not block for it

#### Scenario: Retry after a step is still a fix
- **WHEN** `npm test` failed, then `make db` and `npm test` succeed in the same context
- **THEN** the failure is fixed, not closed as a retry

### Requirement: Stop hook asks for a lesson once
When Claude ends a turn and the session has fixed failures not yet offered, the Stop hook SHALL block the stop once, with a reason that lists each failed command, its error, the fix and the commands between (at most 5 pairs), and asks Claude to save the ones that show how the project works as lessons with the `remember` skill, ignoring typos and one-off slips.

#### Scenario: Fixed failure at end of turn
- **WHEN** a turn had `npm test` fail and `pnpm test` succeed, and Claude stops
- **THEN** the Stop hook output blocks with a reason naming `npm test`, `pnpm test` and the `remember` skill

#### Scenario: Open failure only
- **WHEN** a turn had a failure with no fix that has not failed 3 times, and Claude stops
- **THEN** the Stop hook does not block

### Requirement: Each pair is offered once
A fixed failure SHALL be marked offered before the Stop hook blocks, and SHALL NOT be offered again. The Stop hook SHALL NOT block when its input says a stop hook is already active, or when the offered mark cannot be saved.

#### Scenario: Second stop
- **WHEN** the Stop hook has blocked for a pair and Claude stops again
- **THEN** the Stop hook does not block

#### Scenario: Stop hook already active
- **WHEN** the Stop hook gets `stop_hook_active: true` and there are new fixed failures
- **THEN** it does not block

#### Scenario: State cannot be written
- **WHEN** `.dolph/state.json` cannot be written
- **THEN** the Stop hook does not block

### Requirement: Existing rules are named
When a fixed failure's command matches the `bash:` pattern of an existing rule, the Stop hook's reason SHALL name that rule's id and say to update it rather than add a second rule.

#### Scenario: Rule already covers the command
- **WHEN** rule `use-pnpm` has `match: "bash: npm "` and a fixed failure's command is `npm test`
- **THEN** the reason names `use-pnpm` and says to update it

### Requirement: A saved lesson prevents the repeat
A lesson saved with a `bash:` match on the failing command SHALL be shown before that command runs in a later session, through scoped recall. This SHALL be checked under `./try-plugin`.

#### Scenario: Next session
- **WHEN** a lesson `Run tests with pnpm test, not npm test` with `match: "bash: \bnpm (test|run)"` was saved, and in a new session Claude tries `npm test`
- **THEN** the call is held once with the lesson's text and why, and Claude runs `pnpm test` instead

### Requirement: Failures hidden by a pipe
When a command whose last pipe stage is `tail`, `head` or `tee` exits 0 and its output holds a failure marker printed by the tool that ran (`ELIFECYCLE`, `npm error`, `npm ERR!`, `command not found`, a Python traceback), the plugin SHALL treat it as failed. It SHALL NOT do so for a command without such a pipe, or one that only looks. The error of such an entry SHALL be the line that holds the marker.

#### Scenario: Piped test run
- **WHEN** `pnpm test 2>&1 | tail -50` exits 0 and its output holds `ELIFECYCLE`
- **THEN** the failure log holds `pnpm test`, with the `ELIFECYCLE` line as its error

#### Scenario: Reading a log file
- **WHEN** `cat build.log | tail -20` prints a line with `npm ERR!`
- **THEN** the failure log does not change

#### Scenario: Error words only
- **WHEN** `node report.js | tail -5` prints `0 errors`
- **THEN** the failure log does not change

### Requirement: Pipe tails are not part of a command
The plugin SHALL store, pair and compare every command without its trailing `| tail`, `| head` and `| tee` stages and without `2>&1`.

#### Scenario: Shared pipe stage
- **WHEN** `node report.js | tail -5` failed and `make build | tail -5` succeeds
- **THEN** the failure stays open

### Requirement: No block for a command that still works
When the fix of a failure runs the failed command again, the Stop hook's reason SHALL ask for a reminder rule only and SHALL say to add no `forbid` for it.

#### Scenario: Missing step
- **WHEN** `pnpm test` failed and `node scripts/db.js up && pnpm test` succeeded
- **THEN** the reason asks for no `forbid` on `pnpm test`

#### Scenario: Piped failure, rerun after the missing step
- **WHEN** `pnpm test 2>&1 | tail -50` failed and `node scripts/db.js up && pnpm test 2>&1 | tail -50` succeeded
- **THEN** the reason asks for no `forbid` on `pnpm test`

#### Scenario: Look-alike command
- **WHEN** `npm test` failed and `pnpm test` succeeded
- **THEN** the reason still asks for a `forbid` on `npm test`

### Requirement: Repeated failure without a fix
When the same command has failed 3 times with no success of it since, and none of those failures was offered before, the Stop hook of a session that saw one of them SHALL offer the command, asking for a reminder rule with no `forbid` if the cause is a fact about the project. It SHALL then mark all of those failures as offered.

#### Scenario: Third failure
- **WHEN** `make deploy` fails for the third time, across sessions, and never succeeded, and Claude stops
- **THEN** the Stop hook blocks once, naming `make deploy` and its last error

#### Scenario: Offered again only after three more
- **WHEN** `make deploy` was offered and then fails twice more
- **THEN** the Stop hook does not offer it until it fails a third time

#### Scenario: Success resets the count
- **WHEN** `make deploy` failed twice, then succeeded, then failed once
- **THEN** the Stop hook does not offer it
