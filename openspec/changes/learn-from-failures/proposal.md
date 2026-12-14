# Proposal

## Why

Job served: **learn from what went wrong**. When a command fails and Claude finds the way that works (`npm test` fails, `pnpm test` passes; tests fail until `make db` runs first), that knowledge is lost when the session ends, and the next session fails the same way. The PostToolUse and Stop hooks are wired but do nothing yet. This is change 5 of the plan. It needs the store (1), the remember skill and save command (2), and `bash:` rules with hold-once recall (3), so a saved lesson stops the same mistake next time.

## What Changes

- New **failure log**: when a Bash command fails, the plugin records it in `.dolph/state.json`: the command, the start of the error, the session and the time. Both texts go through the redacting write path. Commands that fail as a normal answer (`grep` with no match, `test`, `diff` and similar) and interrupted or denied calls are not logged.
- **Failure-then-fix detection**: when a later Bash command in the same context (main conversation or subagent) succeeds and shares a word with a logged failure (`npm test` then `pnpm test`), the plugin pairs them as a failure and its fix. The commands run in between (`make db`) are kept with it. The same command passing right after it failed, with nothing in between, is a plain retry (a flaky cause). It closes the failure without a lesson.
- Calls that the plugin's own scoped recall held once are not logged as failures, so a rule hold is never offered back as a lesson.
- **Lesson at Stop**: when Claude finishes a turn that holds new failure/fix pairs, the Stop hook stops Claude from ending the turn once. Its reason lists the pairs and asks Claude to save each one that shows how the project really works as a lesson, using the `remember` skill. A typo, a flaky network or a one-off mistake is ignored. Each pair is offered only once, and the hook never blocks twice in a row.
- A lesson is a normal rule. It usually has a `match: bash: <regex>` on the command that failed, so the existing hold-once recall shows it before the same command runs in a later session. Its `why` says what failed and what worked.
- The `remember` skill gets a short section on lessons: how to word them, the `bash:` match, and replacing an existing rule rather than adding a second one.
- The `PostToolUseFailure` hook is registered as well, because Claude Code reports failed tool calls there and not in `PostToolUse`. A spike checks which event carries a non-zero Bash exit, and with which fields.

Out of scope:
- Failures of tools other than Bash (a failed `Edit` or `Read`). These are mostly Claude's own slips, not facts about the project. They can be added later if a spike shows value.
- Turning a command that fails again and again into a rule without a fix being seen (an extension idea). Not planned. The failure log keeps what is needed to do it later.
- Counting rule breaks and blocking (escalating from reminder to block): change 7 (enforce-repeated-breaks).
- Merging a lesson with a contradicting rule: change 6 (instruction-hygiene). Until then the skill asks Claude to update the existing rule by id.
- Any model call. Detection uses plain string checks. Claude decides in the session whether a pair is worth a lesson.

## Capabilities

### New Capabilities
- `failure-learning`: the failure log, failure/fix pairing, the Stop-hook lesson prompt with its once-only and loop guards, and what a lesson looks like when saved.

### Modified Capabilities
- `hook-runtime`: the plugin also registers `PostToolUseFailure`. The Stop hook may block once, so Claude can save a lesson.
- `decision-capture`: the remember skill also covers lessons learned from a failure.

## Impact

- New `solution/scripts/lib/failures.js` (logging, filters, pairing, lesson prompt).
- `solution/scripts/hook.js`: PostToolUse, PostToolUseFailure and Stop handlers. The output code also allows the Stop hook's top-level `decision`/`reason` fields.
- `solution/hooks/hooks.json`: register `PostToolUseFailure`.
- `solution/skills/remember/SKILL.md`: a lessons section.
- `.dolph/state.json` gains a `failures` list, capped and redacted. It stays local and gitignored.
- Tests in `solution/tests/`. No new dependencies, no network.
