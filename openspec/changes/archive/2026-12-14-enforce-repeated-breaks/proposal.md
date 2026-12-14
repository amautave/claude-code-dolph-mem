# Proposal

## Why

Job served: **stop a rule being broken again**. Today a rule only reminds: scoped recall holds the first matching call once per session, then lets every later one through. A rule Claude keeps breaking ("never run `npm test` here", "never edit `src/gen/`") is shown again and again, and broken again. This is change 7 of the plan. It builds on the store (1), the save command (2), hold-once recall and its matchers (3), and lessons from failures (5), which are the rules most likely to be broken again.

A rule's `match` and `paths` say *when* a rule applies, not *what breaks it*: `match: bash: git push` for "run the tests before you push" must never block every push. So a rule needs its own pattern for the action that breaks it.

## What Changes

- New optional rule field **`forbid`**: `bash: <regex>` (tested on a Bash command) or `edit: <glob>` (tested on the file of an `Edit`, `Write`, `MultiEdit` or `NotebookEdit`). It names the action that breaks the rule. The save command accepts `forbid` and `enforce` (`remind` or `block`). `enforce: block` needs a `forbid`.
- **Automatic break count**: when Claude tries a `forbid` action after the rule was shown in that context (main conversation or subagent), the PreToolUse hook counts one break in `.dolph/state.json`. A rule not yet shown is held once and shown, as scoped recall does today, and that attempt is not counted. A project-wide rule counts as shown from session start, because Claude Code loads it.
- **Reported breaks**: when the user says a saved rule was broken ("you ran npm again"), Claude records one break with a new `break` command (`id: <rule id>` on stdin). The UserPromptSubmit hook adds a short nudge when a prompt looks like such a correction. This covers rules with no `forbid`.
- **Escalation after 2 breaks**: the first break is let through with a warning in context ("break 1 of 2, next time it is blocked"). The second break turns the rule to `enforce: block` in its file, through the redacting write path, and denies the call. A rule without `forbid` that reaches 2 breaks cannot block: the `break` command tells Claude to ask the user for the action that breaks it and save it as `forbid`.
- **Block**: every call that matches a blocked rule's `forbid` is denied, in every session and context, with the rule's id, text, why and how to lift it. Only the user lifts a block: Claude saves the rule again by `id` with `enforce: remind`, which also resets its count.
- The SessionStart index marks blocked rules, so Claude knows them before acting.
- The `remember` skill explains `forbid` and `enforce`, gives lessons a `forbid` on the failing command, and says how to record a break the user reports.

Out of scope:
- Detecting a break with a model call, or from Bash commands that write files (`sed -i src/gen/x`). Only the listed tools and patterns count. A model judge is a possible later improvement.
- Rules that live only in hand-written CLAUDE.md lines. To count or block one, Claude first saves it as a dolph-mem rule with a `forbid` (the skill says how).
- Decay of break counts over time, or per-user counts.
- Sweeping every stored value for secrets, and `.env` hardening: change 8 (secret-guard-hardening).
- README and demo of the escalation: change 9 (docs-and-packaging).

## Capabilities

### New Capabilities
- `rule-enforcement`: the `forbid` pattern, counting breaks (automatic and reported), escalation from remind to block after 2 breaks, denying blocked actions, lifting a block, and the state it keeps.

### Modified Capabilities
- `memory-store`: rule frontmatter gains `forbid`; `enforce: block` needs a `forbid`; the format of `forbid` is validated on save.
- `decision-capture`: the save command takes `forbid` and `enforce`; a new `break` command; a nudge on prompts that report a broken rule; the index marks blocked rules; the skill explains breaks and blocking.

## Impact

- New `solution/scripts/lib/enforce.js` (forbid matching, break counter, escalation, deny reasons) and `solution/scripts/break.js`.
- `solution/scripts/lib/rules.js`: the `forbid` field and its checks.
- `solution/scripts/hook.js`: PreToolUse checks `forbid` before scoped recall; UserPromptSubmit adds the break nudge.
- `solution/scripts/remember.js`: `forbid` and `enforce` fields, count reset on `enforce: remind`.
- `solution/scripts/lib/approve.js`: approves the `break` command.
- `solution/scripts/lib/capture.js`: break nudge and blocked marks in the index.
- `solution/skills/remember/SKILL.md`: forbid, enforce, breaks.
- `.dolph/state.json` gains `breaks` (rule id to count and last date). Local, gitignored, no text from prompts or commands.
- Tests in `solution/tests/`. No new dependencies, no network, no model call.
