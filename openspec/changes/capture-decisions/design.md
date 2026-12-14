# Design

## Context

Change 1 left `rules.save/list` (redacting, one file per rule), `claudemd.writeBlock`, `state`, and a `hook.js` with empty handlers. Rules with no `paths:` load natively from the start of a session; rules with `paths:` load once Claude reads a matching file (verified in change 1, task 1.3). Under `./try-plugin` only the plugin and the project's own `.claude/` load. See proposal.md for why this change exists.

## Goals / Non-Goals

**Goals:**
- Claude saves a decision in-session with one command, with no model or network call from the plugin.
- Who/when/why are always present on a captured rule, even when Claude leaves out who or when.
- The hooks stay cheap: plain regex on the prompt, one directory read at session start.

**Non-Goals:**
- Judging whether a prompt really is a decision. The hook only nudges; Claude decides.
- Duplicate or contradiction detection (change 6). The skill asks Claude to reuse an id it already sees in context; nothing checks it.
- Writing to the `CLAUDE.md` block. Project-wide rules are rule files without `paths:`; they already load natively, so a second copy in `CLAUDE.md` would only duplicate them. The block stays unused for now.

## Decisions

### What is written, and where

| What | Where | Writer |
|---|---|---|
| A captured rule | `<project>/.claude/rules/dolph/<id>.md` | `remember.js` → `rules.save` → `safeWrite` |

Nothing else. The hooks write nothing: the nudge and the index go to Claude's context through hook output only. The prompt text is never stored by a hook; only what Claude passes to the save command is stored, and that passes through `rules.save`, which redacts each field before deriving the id and before writing (change 1). So a secret in the prompt reaches disk only if Claude copies it into the rule, and then it is masked.

### Save command: `scripts/remember.js`, plain lines on stdin

```
node "<plugin>/scripts/remember.js" <<'DOLPH'
text: Use pnpm, not npm.
why: The lockfile is pnpm-lock.yaml
paths: web/**
DOLPH
```

One `field: value` per line; `paths` repeats, one glob per line (globs can hold commas). A quoted heredoc needs no shell escaping. JSON was tried first: Claude Code rejects braces with quotes in a command, and Claude then wrote the input to a temp file, outside the redacting write path. Root from `projectRoot()`: `CLAUDE_PROJECT_DIR`, else the nearest folder with `.git` at or above cwd, else cwd. The variable is not set in Claude's Bash tool and cwd follows `cd`, so plain cwd would write rules into subfolders. The search stops at the home folder, so a dotfiles repo there is never picked.

Defaults: `said_at` = `new Date().toISOString().slice(0, 10)`. `said_by` = `git config user.name` run in the project root (`child_process.execFileSync`, 2 s timeout, errors ignored), else `user`. The git name is already public in the repo's history, so storing it adds no new personal data; the email is never read.

Validation: `text` and `why` non-empty strings, `paths` an array of strings if present, `id` passed through to `rules.save` (which validates its shape). Unknown keys are dropped. `enforce` is not accepted here: blocking comes in change 7; `rules.save` defaults it to `remind`.

Output: `saved <id> .claude/rules/dolph/<id>.md`, exit 0. Errors: message on stderr, exit 1. Unlike hooks, this command must fail loudly so Claude sees a failed save.

### Finding the script from the skill

Claude Code prints `Base directory for this skill: <abs path>` when it loads a skill. The skill tells Claude to run `node "<base directory>/../../scripts/remember.js"`. This works whatever `${CLAUDE_PLUGIN_ROOT}` substitution a given Claude Code version does in skill text. Alternative: put the script in the skill folder; rejected, it would sit outside `scripts/`, where the guard tests look for stray writes and network use.

### Approving the save (PreToolUse)

`lib/approve.js` returns true for two calls only: the `Skill` tool with `dolph-mem:remember`, and a `Bash` command whose first line is exactly `node "<this plugin>/scripts/remember.js" <<'DOLPH'` (or the `skills/remember/../../` spelling) and whose only `DOLPH` line is the last one. The path is compared as a literal string, never resolved, so `$(…)` or `..` cannot slip in. The quoted delimiter means the body is not expanded. Anything else gets no decision. The user's deny rules still win.

No `allowed-tools` in the skill: it made a model-invoked skill ask for permission, and `Bash(node:*)` would approve any node command. Alternative: keep one approval prompt; rejected, since headless runs could never save.

### Skill text (`skills/remember/SKILL.md`)

Short, imperative. Steps:
1. Write the rule as one or two imperative sentences that stand alone (no "as discussed").
2. `why`: the reason the user gave or that is plain from the conversation. If there is none, write `not stated`. Never invent one.
3. `said_by`: the user's name if known in the session, else leave it out (the command fills it).
4. `paths`: only when the decision is about certain folders or files; globs relative to the project root.
5. If a rule in context already covers this decision, pass its `id` to update it instead of adding a second rule.
6. Never put secret values in the rule; describe them ("the Stripe key in .env").
7. Run the command, then tell the user in one line what was saved and where.

`description` names the triggers ("remember this", "from now on", a decision or convention the user states) so Claude can pick the skill without the nudge.

### Decision nudge (UserPromptSubmit)

`lib/capture.js` exports `looksLikeDecision(prompt)`: case-insensitive regexes on the prompt:
`from now on`, `going forward`, `from here on`, `\b(always|never)\b`, `\bdon'?t ever\b`, `\bwe (decided|agreed|chose|settled on)\b`, `\blet'?s (always|never|stick to|standardi[sz]e)\b`, `\bremember (that|to|this)\b`, `\b(use|prefer) \S+ (instead of|over|rather than)\b`, `\bmake (it|this) a rule\b`.
Prompts starting with `/` are skipped (slash commands, including `/dolph-mem:remember` itself).

Match → stdout
```json
{"hookSpecificOutput": {"hookEventName": "UserPromptSubmit", "additionalContext": "dolph-mem: this message may state a lasting decision or rule. If it does, save it with the dolph-mem:remember skill, with why it was decided. If it is a one-off request, ignore this."}}
```
No match → no output. Regex over a model call: no network, no cost, a hook budget of milliseconds. False positives ("why does this never work") cost one ignored line of context; the nudge text says to ignore one-off requests.

### Memory index (SessionStart)

`lib/capture.js` exports `indexText(rules)`; the handler calls it with `rules.list(root)`. Output via `hookSpecificOutput.additionalContext` with `hookEventName: "SessionStart"`:

```
dolph-mem project memory: 2 project-wide rules are loaded from .claude/rules/dolph/.
Folder-scoped rules (load when you work on matching files):
- no-edit-legacy-checkout [src/legacy/**]: Do not edit files under src/legacy/checkout until…
Save new lasting decisions with the dolph-mem:remember skill.
```

Limit: 20 scoped rules, text cut to 80 characters; past the limit, `…and N more in .claude/rules/dolph/`. Project-wide rules are counted, not listed, since their full text is already in context. No rules → no output, so a fresh project sees nothing from the plugin.

### Hook output contract

Handlers return a string (additional context) or nothing; `hook.js` prints the JSON wrapper. One place builds the JSON, and any throw still ends in exit 0 with no stdout (fail open, unchanged).

### Tests

`node --test solution/tests/*.test.js`:
- `capture.test.js`: decision vs ordinary prompts, slash prompts skipped, index with mixed rules, empty, and over-limit.
- `remember.test.js`: spawn `remember.js` on a temp project: full input round trip, defaults (temp git repo with `user.name`, and no repo), missing why, a bad line, update by id, `ghp_` token and `.env` value redacted.
- `hook.test.js`: extend with a decision prompt (context names the skill), an ordinary prompt (empty), and SessionStart on a temp project with rules; the existing "silent on garbage" cases stay.
- `guards.test.js` banned `child_process` in all of `scripts/`. It now allows it in `remember.js` only, for the one `execFileSync('git', …)` call that reads the user's name. Outside a git repo the name is not read, so a global git name is not stored for a non-git project.

## Findings from ./try-plugin (task 4, default permission mode, `claude -p`)

- The skill's heredoc command is rejected: `Contains brace with quote character (expansion obfuscation)`. JSON in a heredoc does not work. Claude then wrote the input to a temp file, which puts unredacted text on disk outside the single write path.
- With `allowed-tools` in the skill, a model-invoked `remember` is refused until the user allows the skill. Typed `/dolph-mem:remember` runs, and `node` is pre-approved.
- Without `allowed-tools`, the skill launches freely but the `node` command needs approval.
- The skill found the script through its base directory as designed.

After the plain-line format and the PreToolUse approval: a model-invoked save and a typed `/dolph-mem:remember` both wrote the rule with no permission denial and no side file, and a new session listed both rules. Not tried in an interactive session.

## Risks / Trade-offs

- [Claude ignores the nudge] → the skill description also triggers on decision words; the try-plugin check (task 4) confirms a save happens end to end.
- [Nudge fires too often and adds noise] → one sentence, only on matching prompts, never stored. Tune the regex list if the try-plugin run shows noise.
- [`Base directory` line format changes in a future Claude Code] → the skill also says the script is `scripts/remember.js` in the plugin folder, so Claude can find it.
- [Git `user.name` absent or a placeholder] → falls back to `user`; who-said-it stays present, if less precise.
- [Duplicates before change 6] → the skill asks Claude to reuse ids it sees; a duplicate file is harmless and change 6 cleans it up.
