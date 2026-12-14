**Their words:** `/openspec-propose capture-decisions`

**What I did:** I read the project's OpenSpec context, the three existing specs, the archived scaffold change and the plugin code in `solution/`. I created the OpenSpec change `capture-decisions` and wrote its proposal, one new spec (`decision-capture`), a design and a task list. Main choices: a `remember` skill that runs a save script (`scripts/remember.js`, JSON on stdin) through the existing redacting `rules.save`; `said_by` defaults to git `user.name`, else `user`; `said_at` defaults to today's UTC date; a regex nudge on UserPromptSubmit; an index of rules at SessionStart. The plugin's CLAUDE.md block is not used in this change. `openspec validate --strict` passes. I wrote no plugin code.

**Files changed:**
- openspec/changes/capture-decisions/.openspec.yaml
- openspec/changes/capture-decisions/proposal.md
- openspec/changes/capture-decisions/specs/decision-capture/spec.md
- openspec/changes/capture-decisions/design.md
- openspec/changes/capture-decisions/tasks.md

**Where it stands:** Planning is done. I am waiting for them to review it and ask me to apply it.
