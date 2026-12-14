**Their words:**

/openspec-propose scoped-recall

(Answer to my question about where task and moment rules live: "Separate folder (Recommended)")

**What I did:**

- I read the existing code, the specs and the capture-decisions change, plus the memory note that the rule-timing checks belong in this change.
- I asked one question: where to store rules scoped by task or moment. They chose a separate folder, `.claude/dolph/rules/`, which Claude Code does not load.
- I created the OpenSpec change `scoped-recall` with a proposal, four spec deltas (scoped-recall, memory-store, secret-redaction, decision-capture), a design and tasks. `openspec validate --strict` passes.
- Two design choices are mine: a `match` field (`prompt:` or `bash:` regex), and a deny-once hold before edits and commands, because PreToolUse context arrives only after the tool runs.
- The tasks cover `./try-plugin` checks in the same session, after `/compact`, after `/clear` and in the next session.
- I changed no code.

**Files changed:**

- openspec/changes/scoped-recall/.openspec.yaml
- openspec/changes/scoped-recall/proposal.md
- openspec/changes/scoped-recall/design.md
- openspec/changes/scoped-recall/tasks.md
- openspec/changes/scoped-recall/specs/scoped-recall/spec.md
- openspec/changes/scoped-recall/specs/memory-store/spec.md
- openspec/changes/scoped-recall/specs/secret-redaction/spec.md
- openspec/changes/scoped-recall/specs/decision-capture/spec.md

**Where it stands:**

Waiting for them. The plan is ready for review. Before this change can be archived, capture-decisions has to be archived (task 1.1).
