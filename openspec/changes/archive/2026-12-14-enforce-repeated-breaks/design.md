# Design

## Context

See proposal.md for why. What exists:

- `rules.js` saves and parses rules; `enforce` (`remind`/`block`) is already a stored field, defaulted to `remind`, but nothing reads it. `matcher()` parses `prompt:`/`bash:`.
- `hook.js` PreToolUse: approves the plugin's own commands, then for `Read`/`Edit`/`Write`/`MultiEdit`/`NotebookEdit`/`Bash` finds rules by `paths` or `bash:` match and holds the call once per context (`recall.unseen`, `recall.add`, keys `id#hash` in `state.seen[context]`).
- `recall.reset` at SessionStart marks project-wide rules as shown in the main context, because Claude Code loads them.
- `state.json` is written only through `state.write`, which redacts every string.
- `approve.js` approves the exact heredoc shape for `remember.js` and `retire.js`.

## Goals / Non-Goals

**Goals:**
- A break is counted only when Claude knew the rule (it was shown in that context) or the user says so.
- Escalation is visible and durable: the rule file itself says `enforce: block`, so the whole team gets the block through git.
- A blocked action is denied before it runs, even with no session id and no state file.

**Non-Goals:**
- Guessing what breaks a rule from its text. `forbid` is written by Claude in session, from what the user said.
- Blocking by `match` or `paths`: they stay "when to remind".

## Decisions

### 1. A separate `forbid` field, not `match`/`paths`
`match: bash: git push` means "remind before a push". Blocking it would forbid all pushes. A second field keeps the two meanings apart. Format mirrors `match`: `bash: <regex>` (case-insensitive, same `matcher` code) and `edit: <glob>` (same `globRegExp` as folder scope). `forbid` does not decide the storage folder: a rule with only `forbid` is project-wide and stays in `.claude/rules/dolph/`.
Alternative: a `kind: prohibition` flag that reuses `match`/`paths`. Rejected: a folder rule "in `web/` use pnpm" has `paths: web/**`, yet editing `web/` is not a break.

### 2. Order in PreToolUse
After `approves` and before scoped recall:
1. Find rules whose `forbid` matches the call (`Bash` command, or file of an edit tool).
2. Any of them `enforce: block` → deny with the block reason. No state is read or written.
3. Each `remind` rule already shown in this context (`recall.unseen` says no) → count a break.
   - Any reaches 2 → save it with `enforce: block` (`rules.save` with the parsed rule, `enforce: 'block'`), deny with the block reason. If the save throws, fail open: keep the count, no deny.
   - Else → remember a warning line for the context output.
4. Unseen `remind` rules whose `forbid` matched join the `found` list of scoped recall, so they are held once and shown exactly like a `match` or `paths` hit (same `HELD` text, so the failure log skips the hold).
5. Scoped recall runs as today. If it holds, the reason also gets the warning lines; if not, the warning lines become `additionalContext`.

Keeping 4 inside recall reuses its once-per-context tracking, subagent keys and "no session → context only" rule unchanged.

### 3. Counter in state, block in the rule file
`state.breaks = { <id>: { count, at } }`, `at` a UTC date. Ids only, so nothing from a command or prompt is stored. The block itself is `enforce: block` in the rule file: committed, read by every hook without state, and visible to the user. Counts for ids no longer in `rules.list` are ignored; they are not pruned (bounded by the number of rules ever saved, a few bytes each).
Alternative: the block only as a count in state. Rejected: state is local and gitignored, so a clone or a teammate would lose the block.

### 4. Threshold is 2
User decision: second break blocks. One constant `BLOCK_AFTER = 2` in `lib/enforce.js`.

### 5. Reported breaks: `scripts/break.js`
Stdin `id: <rule id>` via `parseFields`, same heredoc shape as `remember.js`/`retire.js`, so `approve.js` extends `SCRIPTS` to it and no permission is asked. It shares `enforce.count(root, rule)` with the hook. Output lines:
- `dolph-mem: <id> broken 1 of 2. Next time it is blocked.`
- `dolph-mem: <id> broken 2 times, now blocked: <forbid>.`
- `dolph-mem: <id> broken 2 times but has no forbid, so it cannot block. Ask the user what action breaks it and save it by id with forbid.`
An already blocked rule prints that it is blocked and does not count. Unknown id: stderr, exit 1, nothing written.

### 6. Lifting
`remember.js`: a save by `id` without `enforce` keeps the rule's current `enforce`, so a plain update (new wording, new `why`) never lifts a block by accident. Only an explicit `enforce: remind` lowers it, and then the count for that id is deleted from state. The hook never lowers `enforce`.

### 7. Break nudge
`capture.js` gets `looksLikeBreak(prompt)`: patterns like `\byou\b.*\bagain\b`, `\bi (told|asked) you\b`, `\byou forgot\b`, `\bdidn['’]?t i (say|tell)\b`, `\bstill (using|doing|editing|running)\b`. Same `/`-prefix skip as `looksLikeDecision`. The nudge names the remember skill's "record a break" section. Prompts are not stored.

### 8. Index
`indexText` appends `Blocked (repeatedly broken, every matching action is denied):` and `- <id> [<forbid>]` per blocked rule. Every blocked rule is listed: the spec requires it, so the 20-line limit does not apply.

### What is written, where, and secrets
- Rule files (`enforce`, `forbid`): through `rules.save`, which redacts each field before serializing. `forbid` joins `FIELDS`, so it is redacted like `match`.
- `.dolph/state.json` `breaks`: ids, counts, dates, through `state.write` (redacted, gitignored).
- Deny reasons and context: rule text already on disk (redacted at save). The command or file path of the call is never echoed.
- No new write path; `guards.test.js` keeps checking that only `lib/write.js` writes.

## Risks / Trade-offs

- [A `forbid` regex that is too wide blocks good commands, e.g. `npm` also hits `pnpm`] → skill tells Claude to use `\b` and check it does not match what works; the deny reason says to ask the user, and the user can lift it.
- [Bash can edit a file without an edit tool (`sed -i`, `cat >`)] → not counted; an `edit:` rule can be paired with a `bash:` forbid by hand. Noted out of scope.
- [The hold of an unseen rule plus the retry means a single wrong intent can count as break 1] → intended: Claude saw the rule and tried again anyway. Two breaks are still needed.
- [Counter is per clone] → only the count is local; once blocked, the block is in git.
- [Nudge false positives ("you can run it again")] → the nudge only asks Claude to judge; nothing is counted without the command.
- [State write fails] → no count, no escalation, call not denied (hooks fail open). A blocked rule still denies, since it needs no state.

## Migration Plan

Existing rules have `enforce: remind` and no `forbid`: behaviour is unchanged until a `forbid` is saved. Rollback: remove the PreToolUse step; rule files with `forbid`/`enforce: block` still parse.
