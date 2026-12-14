# Spec Delta

## MODIFIED Requirements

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

### Requirement: Looking is never a fix
A command that only looks (`grep`, `rg`, `test`, `[`, `diff`, `cmp`, `which`, `pgrep`, `command -v`, `git diff`, `git status`, `git log`, `git show`, `git ls-files`, `git branch` with no name, `cat`, `ls`, `head`, `tail`, `find`, `echo`) and the plugin's own scripts SHALL NOT fix a failure. A command run in the background SHALL NOT count as a success.

#### Scenario: Looking is not fixing
- **WHEN** `npm test` failed and `grep test package.json` then succeeds
- **THEN** the failure stays open, and a later `pnpm test` can still fix it

#### Scenario: Git read is not fixing
- **WHEN** `git push` failed and `git branch -a && git log --oneline` then succeeds
- **THEN** the failure stays open

### Requirement: Stop hook asks for a lesson once
When Claude ends a turn and the session has fixed failures not yet offered, the Stop hook SHALL block the stop once, with a reason that lists each failed command, its error, the fix and the commands between (at most 5 pairs), and asks Claude to save the ones that show how the project works as lessons with the `remember` skill, ignoring typos and one-off slips.

#### Scenario: Fixed failure at end of turn
- **WHEN** a turn had `npm test` fail and `pnpm test` succeed, and Claude stops
- **THEN** the Stop hook output blocks with a reason naming `npm test`, `pnpm test` and the `remember` skill

#### Scenario: Open failure only
- **WHEN** a turn had a failure with no fix that has not failed 3 times, and Claude stops
- **THEN** the Stop hook does not block

## ADDED Requirements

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
