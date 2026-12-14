# Proposal

## Why

The store from change 1 can hold rules, but nothing puts a rule in it yet. Job "remember decisions" needs Claude to save a decision when one is made, with who said it, when and why, and to know in a later session what was saved. This is change 2 of the plan; scoping, retirement and the other jobs build on rules captured here.

Serves: **Remember decisions (who/when/why)**. Hard constraints kept: every write goes through the single redacting write path; no model or network call (Claude writes the memory in-session).

## What Changes

- A `remember` skill (`/dolph-mem:remember`) that tells Claude how to turn a decision into a rule and save it, with `said_by`, `said_at`, `why` and an optional folder scope (`paths`).
- A small save script the skill runs, fed plain `field: value` lines. It fills `said_by` and `said_at` when Claude leaves them out, saves through `rules.save` (redacted), and prints the saved id and file path.
- The UserPromptSubmit hook spots prompts that look like a lasting decision ("from now on", "always", "never", "we decided", "remember that", …) and adds a short nudge to Claude's context to save it with the skill. The hook stores nothing itself.
- The PreToolUse hook approves the plugin's own `remember` skill and its exact save command, so saving needs no permission prompt. Nothing else is approved.
- The SessionStart hook adds a short index of saved rules to Claude's context, so Claude knows what memory exists, including folder-scoped rules that are not loaded yet.

Out of scope, and who picks it up:
- Injecting scoped rules on tool use and prompts, task and moment scope, the shape of `match` → **scoped-recall (3)**.
- Evaluating `until:` and stale rules → **rule-retirement (4)**.
- Lessons from failures → **learn-from-failures (5)**.
- Detecting duplicates and contradictions, replacing old rules, `/tidy`, size limits → **instruction-hygiene (6)**. Here the skill only tells Claude to update an existing rule (same id) instead of adding a second one when it notices one.
- `enforce: block` behavior → **enforce-repeated-breaks (7)**.
- Wider secret sweep → **secret-guard-hardening (8)**.
- README → **docs-and-packaging (9)**.

## Capabilities

### New Capabilities
- `decision-capture`: how decisions become rules (the remember skill and its save command), the decision nudge on user prompts, and the memory index given to Claude at session start.

### Modified Capabilities
- `memory-store`: project root resolution falls back to the nearest git root, so a save from a subfolder lands in the project.

`hook-runtime` already lets later changes give hooks output; hooks still fail open and stay silent when they have nothing to add.

## Impact

- New: `solution/skills/remember/SKILL.md`, `solution/scripts/remember.js`, `solution/scripts/lib/capture.js` (decision detection, index text), tests.
- Changed: `solution/scripts/hook.js` (SessionStart, UserPromptSubmit and PreToolUse handlers), `solution/scripts/lib/approve.js`.
- Writes: only rule files in `<project>/.claude/rules/dolph/`, through the existing write path. No new store, no dependency.
