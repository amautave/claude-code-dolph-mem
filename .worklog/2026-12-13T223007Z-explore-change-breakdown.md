# Work log: explore how to split the plugin into OpenSpec changes

**Their words:**
> /openspec-explore *(sent twice, interrupted both times, no text)*

> /openspec-explore Read all instruction files, docs, and existing structure in this kick-off repo. Help me break building this Claude Code plugin into small, sequential OpenSpec changes (e.g., manifest & scaffold, core commands/skills, hooks/MCP, validation & packaging). Propose a dependency-ordered list of change names and what each slice covers.
> These are the initial thoughts/questions/topics to consider based on the first reading session:
>
> ## Decisions to make
>
> 1. Which type of memory mechanism fits better?
> 2. Rules to:
>     1. Remember facts/decisions/..
>     2. How to retire a rule once it's met or it's gone stale
>     3. Scope: rules should apply to a folder content, task or moment it applies to
>         1. Folder, task, moment
> 3. Learn from failures: register errors and fixes so the agent can
> 4. Instructions clean: do not add rules/lines that contradict others. Old ones can be and must be updated/removed. No duplicates.
> 5. Enforce rules that constantly keep getting broken by BLOCKING the action, rather than repeating a reminder.
>     1. Should a counter should be implemented to know how many times a rule has been broken?
> 6. Plugins must never store secrets between sessions.

**What I did:**
- In explore mode (read-only), I read README.md, CLAUDE.md, check, try-plugin, both plugin manifests, .claude/settings.json and .worklog/README.md, and checked the OpenSpec state (no changes or specs yet) and which runtimes are installed.
- Proposed a hybrid memory design: markdown rule files with frontmatter as the readable source of truth, using Claude Code's native path-scoped rules for folder scope, plus a small gitignored state file for counters and failure logs. Hooks handle task scope, moment scope, retirement, enforcement and secret redaction.
- Answered the counter question (yes: it drives the escalation from reminding to blocking).
- Proposed 9 dependency-ordered changes and asked the user to confirm the memory design before anything is captured.
- I wrote no OpenSpec artifacts or code.

**Files changed:**
- `.worklog/2026-12-13T223007Z-explore-change-breakdown.md` (this entry)

**Where it stands:** Waiting for them to confirm the memory design (and the runtime choice) before I capture any changes.
