# Design

## Context

Changes 1 and 2 left `rules.save/list/remove` (one folder, redacting), `state.read/write`, `capture.indexText`, `remember.js` and a `hook.js` with a handler table. Native loading, as verified in change 1: rules without `paths:` load at session start, and rules with `paths:` load once Claude reads a matching file. Nobody has checked whether rule files written mid-session are picked up, or what survives `/compact` and `/clear`. The hooks receive `session_id`, `cwd`, `prompt` (UserPromptSubmit), `tool_name`/`tool_input` (PreToolUse) and `source` (SessionStart: `startup`, `resume`, `clear`, `compact`). Context from a PreToolUse hook reaches Claude together with the tool result, after the tool has run. Only a `deny` reason reaches Claude before the action. See proposal.md for why this change exists.

## Goals / Non-Goals

**Goals:**
- Claude has a scoped rule's text before it acts in that scope, not after.
- Each rule costs context once per session (and once more after a compact or clear).
- Plain regex and glob in milliseconds. No model call, no network, no new dependency.

**Non-Goals:**
- Guessing scope from rule text. Claude sets `paths` or `match` when it saves the rule.
- Glob features beyond `**`, `*`, `?` and `{a,b}`. That covers the globs the skill tells Claude to write.
- Scoping on Grep or Glob tools, or on files that a Bash command touches.

## Decisions

### What is written, and where

| What | Where | Writer |
|---|---|---|
| Rule with `match` | `<project>/.claude/dolph/rules/<id>.md` | `remember.js` → `rules.save` → `safeWrite` |
| Other rules (unchanged) | `<project>/.claude/rules/dolph/<id>.md` | same |
| Shown-rule tracking | `<project>/.dolph/state.json`, key `seen` | `hook.js` → `state.write` → `safeWrite` |

`seen` is `{ "<session_id>" or "<session_id>/<agent_id>": ["<rule id>#<8-hex sha1 of text>", …] }`. It holds no prompt, command, path or rule text, only ids and short hashes. It still goes through `state.write`, which redacts every string. `safeWrite`'s allow-list gains `.claude/dolph/rules/` only; the rest of `.claude/dolph/` stays refused. Secrets cannot reach the new folder by any other route than rule files, and those are redacted field by field as before.

### Two rule folders

`rules.js` gets `DIRS = { native: '.claude/rules/dolph', plugin: '.claude/dolph/rules' }`. `save` picks `plugin` when `match` is set. On an update by id, it deletes the copy in the other folder (through `safeRemove`), so a rule never exists twice. A free id is checked against both folders. `list` reads both and adds the field `dir` to each rule, as the folder relative to the project root. `remove(id)` tries both.

Alternatives were one folder with always-loaded match rules, or a sentinel `paths:` glob. The user chose the separate folder in the propose session on 2026-12-14.

### Match format and validation

`match: "prompt: <regex>"` or `"bash: <regex>"`. Parse with `/^(prompt|bash):\s*(.+)$/`, then `new RegExp(pattern, 'i')`. `rules.save` validates (kind, compiles, not with `paths`) so every writer gets the check. `remember.js` adds `match` to its accepted fields. Rules with a broken `match` found on disk are skipped by the matchers, not fatal.

A regex over a keyword list: Claude writes it, a pipe gives alternatives (`prompt: migration|schema`), and change 7 can reuse it to block. Only two kinds: a prompt is the task signal, and a Bash command is the moment. A `tool:` kind waits until a real case needs it. The user confirmed these two kinds on 2026-12-14.

### Glob matching (`lib/recall.js`)

`globRegExp(glob)`: escape, then `**/` → `(?:.*/)?`, `**` → `.*`, `*` → `[^/]*`, `?` → `[^/]`, `{a,b}` → `(?:a|b)`, anchored. The file path is `path.relative(root, file_path)` with `/` separators. A path outside the root (starting with `..`) matches nothing. Why not `path.matchesGlob`? It is still experimental in Node 22 and prints a warning.

### Where each rule is shown

| Event | Trigger | Rules | Output |
|---|---|---|---|
| SessionStart | any source | none shown | reset `seen[session]` to the keys of current project-wide rules (they load natively); index as before, plus match rules |
| UserPromptSubmit | each prompt | `prompt:` rules matching; project-wide rules not in `seen` | `additionalContext` (with the decision nudge if any) |
| PreToolUse | `Read` | `paths` rules matching `file_path` | `additionalContext`, call proceeds |
| PreToolUse | `Edit`, `Write`, `MultiEdit`, `NotebookEdit` (`file_path` / `notebook_path`) | `paths` rules matching | `permissionDecision: deny` + reason |
| PreToolUse | `Bash` | `bash:` rules matching `command` | `permissionDecision: deny` + reason |

Rules already in `seen[session]` are dropped first. Nothing left means no output. The plugin's own approval of the remember command (change 2) is checked first and wins.

Text format, one per rule: `- <id>: <text> (why: <why>)`. Header for context: `dolph-mem: project rules for this <prompt|file>:`. Header for a hold: `dolph-mem: held once. Project rules apply to this <file|command>:`, then the list, then `Follow them, then run the call again. It will not be held again this session.` At most 5 rules in full. The rest go on one line, `also: <id>, <id> (in <dir>)`.

### Hold once instead of context

PreToolUse context arrives with the tool result, too late for "before git push, run tests". A one-time `deny` is the only way to put the rule in front of Claude before the action. The key is written to `seen` before the deny is returned, so the retry passes. If the write throws, the hook fails open: no deny, no loop. A `Read` is harmless, so it gets context and is never held. Once a file was read, its folder rules are in `seen` and later edits of it pass straight away.

Alternatives were context only (always too late for moment rules) and deny every time (that is blocking, which belongs to change 7). The user confirmed deny-once for edits and commands on 2026-12-14.

### Session tracking

A subagent has its own context but the same `session_id`, so tracking is per context: the `seen` entry is `session_id` for the main conversation and `session_id/agent_id` for a subagent (the hook input carries `agent_id` only in subagent calls). Otherwise a rule shown to one would never reach the other. The user decided this on 2026-12-14.

`seen` values: rule id plus the hash of its text, so an edited rule counts as new. On `SessionStart` (every source; main conversation only), `seen[session_id]` is set to the keys of the project-wide rules then on disk, and everything else for that session is dropped. That covers:
- startup/resume: native loading has the project-wide rules; nothing else has been shown yet.
- `compact`: the summary may have lost rules; scoped ones are shown again when they match.
- `clear`: a new context; same reset.

Subagent entries are left alone: their contexts were not compacted. The map is pruned to the entries of the 20 most recently written sessions, so subagents do not push other sessions out; an entry is deleted and added again on each write. With no `session_id` in the input, nothing is tracked, and holds turn into context. Without tracking, a hold could deny the same call forever.

State is written only when `seen` changes, so most tool calls read one small JSON file and the rule folders, and write nothing.

### Index

`indexText` adds a section `Task and moment rules (shown when they match):` with `- <id> [<match>]: <first 80 chars>`. It shares the 20-line limit with the folder rules.

### Skill text

The `remember` skill swaps step 4 for: folder decision → `paths`; "when doing X" → `match: prompt: <words of X>`; "before/when running a command" → `match: bash: <command regex>`; otherwise neither. Never both. Example lines go in the field list.

### Tests (`node --test solution/tests/*.test.js`)

- `recall.test.js`: glob cases (`**`, `*`, braces, outside root); prompt and bash matching; seen filtering; hash change; pruning at 20 sessions, subagent entries included; the 5-rule cap.
- `rules.test.js`: the match folder, a clash across folders, an update that moves folders, list and remove over both, and bad or both-scope match refused.
- `write.test.js`: `.claude/dolph/rules/x.md` allowed; `.claude/dolph/x.md` refused.
- `hook.test.js`: spawn `hook.js` on a temp project for each row of the table above, including the hold, then the retry with the same `session_id`; compact reset; a subagent held on its own; no `session_id`; and state made read-only (no deny).
- `remember.test.js`: `match` saved, and `paths`+`match` rejected.
- `capture.test.js`: an index with match rules.

## Findings to collect from ./try-plugin

Spike, 2026-12-14, Claude Code 2.1.346, headless `-p` with stream-json input and only a throwaway plugin:
- A PreToolUse `deny` reason reaches Claude as an error tool result (`PreToolUse:Bash hook error: <reason>`). Claude followed it, retried, the retry ran, and the run ended with `success`.
- `session_id` is on SessionStart and PreToolUse input.
- SessionStart `source` is `compact` after `/compact` (same session id) and `clear` after `/clear` (a **new** session id). The reset still does its job: the new id has shown nothing, and the old entry is pruned later.

The task list holds a manual run covering same session, `/compact`, `/clear` and the next session. Record here which rules native loading kept in each case, and whether holds were needed. If native loading already reloads rules after `/compact`, the reset still does no harm: at worst a rule is shown twice.

Full run, 2026-12-14, `./try-plugin` on a throwaway git project: one session with `/compact` and `/clear` between rounds, then a new session. Four rules: folder, task, moment, project-wide.

| Round | Project-wide (native) | Folder rule | Task rule | Moment rule |
|---|---|---|---|---|
| same session | plugin added it on the next prompt | held once on a new-file `Write` | shown on the prompt | `git push` held once |
| after `/compact` | followed | held again | shown again | held again |
| after `/clear` | followed | held again | shown again | held again |
| new session | followed | held again | shown again | held again |

- Native loading keeps project-wide rules, also ones saved mid-session, after `/compact`, `/clear` and in a new process (checked with codeword rules and no tool use). It loads a folder rule again when a matching file is touched.
- The session-start index quotes the first 80 characters of scoped rules, so short rules are also in context after every reset.
- Claude ran `npm test` before each push from the rules it already had; the hold did not have to make it do so.
- Headless `-p`: a hold never ended a run.
- `.dolph/` stayed out of git, and `state.json` held only session ids and rule keys.
- Subagents: a `bash:` rule already shown to the main conversation still held the subagent's call; hook input carries `agent_id` there, and `state.json` got a separate `session_id/agent_id` entry. `prompt:` rules reach only the main conversation, since UserPromptSubmit does not fire for subagents.
- Test trap: Claude Code does not load `CLAUDE.md` or `.claude/rules` from a Claude session's scratchpad folder. Test projects must live elsewhere.

## Risks / Trade-offs

- [Hold adds a round trip and may irritate] → at most once per rule per session; the reason says the retry will pass.
- [`deny` in headless `-p` runs] → Claude gets the reason and retries; the run is not stopped. Checked in the try-plugin task.
- [Claude writes an over-broad regex such as `prompt: .`] → the rule shows once per session, which costs little. Change 6 can flag it.
- [Parallel tool calls race on `state.json`] → atomic rename keeps the file valid. A lost update means at most one extra hold or context line.
- [The native loader and the plugin both show a folder rule after a Read] → one duplicate per session, accepted for robustness after compact.
- [Rules with a `match` are invisible to plain Claude Code without the plugin] → intended; they are listed in the index.
