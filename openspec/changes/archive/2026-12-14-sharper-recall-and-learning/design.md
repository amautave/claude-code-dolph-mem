# Design

## Context

See proposal.md - Why. Current state that shapes the approach:

- `lib/failures.js` logs from PostToolUseFailure, pairs by any shared word, and its Stop text always asks for `forbid: bash:`.
- A piped command exits 0, so only PostToolUse sees it. Bash `tool_response` has `stdout`, `stderr`, `interrupted`, `isImage`, and no exit code (hooks reference).
- `prompt:` rules are matched only at UserPromptSubmit, which does not fire for subagents. SubagentStart can add context but does not get the task; PreToolUse on the `Agent` tool does (`prompt`, `subagent_type`).
- `prompt` and `agent` hook types can only allow or block, so they cannot add rules to context.
- `lib/claudemd.js` has one caller, the sweep.

## Goals / Non-Goals

**Goals:** close the gaps with string checks first; keep every new path fail-open; no model calls (see change `opt-in-model-assist`).

**Non-Goals:** shell parsing beyond splitting on `&&`, `||`, `;`, `|` outside quotes; judging folder or `bash:` rules with a model.

## Decisions

1. **Spikes first** (pipe output, subagent hooks). Each has a stop rule: if it fails, the matching requirement is dropped with the update-change workflow and the limit documented. Alternative: build and see. Rejected: both rest on behavior the docs do not fully state.
2. **Hidden failure = pipe into `tail`/`head`/`tee` plus a tool's own marker.** Checked in PostToolUse, then logged like any failure, with the marker's line as the error. Trailing `| tail/head/tee` stages and `2>&1` are cut before a command is stored, paired or compared, so a piped run matches a plain rerun and `tail` is not a shared word. Alternatives: any error word in output (false alarms on logs and test names); rewriting commands with `set -o pipefail` (changes what the user runs). Rejected.
3. **"Still works" = every part of the failed command is a part of the fix** after prefixes and pipe tails are stripped, compared part by part, not by substring (`pnpm test` contains `npm test`). The `remember` skill's lesson section says the same.
4. **Reading = every part only looks**, with git read subcommands added to the list, used both for logging and for fixing. Alternative: ignore the program name when pairing. Rejected: loses `make build` then `make all`, and changes the shared-word rule.
5. **Repeated failure**: count open entries with the same stored command. A success of that command in any context marks them `passed`. An offer marks every counted entry with the existing `offered` flag, and offered entries are not counted again, so the next offer needs 3 new failures. No new store; the 50-entry cap bounds it.
6. **Subagent task rules in two steps.** PreToolUse on `Agent` matches `prompt:` rules against the task and queues `{type, keys, id}` under the session in state, where `id` is the `tool_use_id` and a missing `subagent_type` means `general-purpose`. PostToolUseFailure on `Agent` drops the entry with that id. SubagentStart takes the oldest entry of its `agent_type`, returns the rules as `additionalContext` and marks them seen for that agent. Alternative: `updatedInput` rewriting the task. Rejected: needs a permission decision, may be denied in auto mode, and changes the user-visible call.
7. **Drop the `CLAUDE.md` block.** Delete `lib/claudemd.js` and the sweep step; remove `CLAUDE.md` from the write allow-list but keep it in the edit guard, which still refuses a secret written there. Alternative: write project-wide rules into the block. Rejected: they already load, so they would appear twice.

### What this change writes, where, and how secrets stay out

- No new file in a user's project. `.dolph/state.json` gains queued subagent rules (agent type, tool call id and rule keys only) and a `passed` flag; both go through the redacting write path.
- A lesson from a repeated failure is a normal rule saved by `remember.js`.

## Risks / Trade-offs

- [A marker appears in healthy output] → only with the three pipe stages, never for commands that only look; the Stop hook still lets Claude dismiss it.
- [Tools with other markers stay unseen] → documented limit.
- [A test that stays red during test-first work reaches 3 failures] → the offer asks for a rule only if the cause is a fact about the project, and Claude can dismiss it.
- [A denied launch that Claude Code does not report as a failure leaves its entry] → at worst one later subagent of that type gets a rule it did not need.
- [Parallel subagents of one type take each other's entry] → at worst one gets a rule meant for its sibling; a queue per type keeps counts even.
- [A project has a hand-made `dolph` block holding a secret] → no longer swept; the plugin never created one.

## Migration Plan

Additive state fields; old state reads as before. Rollback is reverting the commit.
