# Proposal

## Why

Job served: **scope rules (folder / task / moment)**. After change 2, rules are saved but only reach Claude the native way: project-wide rules at session start, folder rules once Claude reads a matching file. Three gaps remain:

- A rule about a task ("when writing migrations…") or a moment ("before `git push`…") has no `paths:`, so Claude Code loads it in every session: it is never scoped.
- A folder rule can be missed when Claude writes a file it never read, so the rule arrives too late or not at all.
- It is unverified whether a rule saved mid-session, or one loaded before `/compact` or `/clear`, is still in Claude's context. Change 2 deferred this check to this change.

## What Changes

- Rules gain a working `match` field: `prompt: <regex>` (task scope, tested on the user's prompt) or `bash: <regex>` (moment scope, tested on a Bash command). A rule has `paths` or `match`, never both.
- Rules with `match` are stored in `<project>/.claude/dolph/rules/<id>.md`, same format, committed to git. Claude Code does not load that folder, so only the plugin shows these rules, and only when they match. The write path is allowed to write there.
- UserPromptSubmit shows the text of `prompt:` rules that match the prompt, and of project-wide rules that were added or changed since the session started.
- PreToolUse shows matching rules before the tool acts:
  - `Read` of a file under a folder rule: the rule is added to context.
  - `Edit` / `Write` / `MultiEdit` / `NotebookEdit` of such a file, or a Bash command matching a `bash:` rule: the first time in a session, the call is held (denied once) with the rule text as the reason. Claude can then follow the rule and retry; the retry passes.
- Each rule is shown at most once per context: the main conversation and each subagent (tracked by session id plus `agent_id` in `.dolph/state.json`). After `/compact` or `/clear` the main conversation's tracking resets, so rules are shown again.
- The save command and the remember skill accept `match`. The session-start index also lists task and moment rules.
- `./try-plugin` checks cover when a saved rule applies: in the session that saved it, after `/compact`, after `/clear`, and in the next session.

Out of scope:
- Holding a call every time, or after repeated breaks: change 7 (enforce-repeated-breaks), which reuses these matchers.
- Retiring rules when `until` is met or the rule is stale: change 4.
- Detecting duplicate or contradicting rules across the two folders: change 6.
- Any model call to judge relevance: matching is plain regex and glob.

## Capabilities

### New Capabilities
- `scoped-recall`: when and how the plugin shows a rule to Claude (prompt, file and command matching, hold-once, once-per-session tracking, reset on compact or clear).

### Modified Capabilities
- `memory-store`: a second rule folder `.claude/dolph/rules/` for `match` rules; the `match` format; list, remove and id uniqueness span both folders.
- `secret-redaction`: the write path also allows `<project>/.claude/dolph/rules/`.
- `decision-capture`: the save command accepts `match` and rejects `paths` with `match`; the session-start index lists task and moment rules.

## Impact

- `solution/scripts/hook.js`: UserPromptSubmit, PreToolUse and SessionStart handlers grow; PreToolUse may now return `deny`.
- New `solution/scripts/lib/recall.js` (glob and match logic, seen tracking).
- `solution/scripts/lib/rules.js`, `lib/write.js`, `lib/capture.js`, `scripts/remember.js`, `skills/remember/SKILL.md`.
- `.dolph/state.json` gains a `seen` map; written by hooks, redacted like all state.
- Tests in `solution/tests/`. No new dependencies, no network.
