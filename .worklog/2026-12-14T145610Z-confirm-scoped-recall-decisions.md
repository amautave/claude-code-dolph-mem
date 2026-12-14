**Their words:**

/openspec-propose Continue with the proposal following the decisiones made: 
- Deny instead of context for edits and commands
- Only two match kinds, prompt: and bash:

**What I did:**

- I re-read the scoped-recall artifacts from disk. They already followed both decisions.
- In design.md I noted that the user confirmed deny-once and the two match kinds on 2026-12-14. I removed the risk line about archiving capture-decisions first, since that is done.
- In proposal.md I removed the "must be archived first" note.
- In tasks.md I ticked task 1.1, because capture-decisions was archived in the previous step.
- `openspec validate scoped-recall --strict` passes, and all 4 artifacts are complete.
- I changed no code.

**Files changed:**

- openspec/changes/scoped-recall/design.md
- openspec/changes/scoped-recall/proposal.md
- openspec/changes/scoped-recall/tasks.md

**Where it stands:**

Waiting for them. The plan is ready to apply.
