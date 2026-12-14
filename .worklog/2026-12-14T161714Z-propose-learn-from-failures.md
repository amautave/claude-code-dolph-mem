# Propose learn-from-failures

**Their words:**

/openspec-propose learn-from-failures

**What I did:**

- I read the plugin code (hook.js, state, write path, recall, remember skill), the existing specs and the brief's "learn from what went wrong" job.
- I checked that the installed Claude Code (2.1.346) knows the `PostToolUseFailure` event and the `stop_hook_active` field.
- I created the OpenSpec change `learn-from-failures` with proposal, design, tasks and three spec deltas: new `failure-learning`, plus changes to `hook-runtime` and `decision-capture`.
- The plan: log failed Bash commands (redacted, capped at 50) in `.dolph/state.json`. Pair a failure with a later related success in the same context. At Stop, block once and ask Claude to save a lesson as a `bash:` rule with the remember skill.
- `openspec validate --strict` passes. No code was changed.

**Files changed:**

- openspec/changes/learn-from-failures/.openspec.yaml
- openspec/changes/learn-from-failures/proposal.md
- openspec/changes/learn-from-failures/design.md
- openspec/changes/learn-from-failures/tasks.md
- openspec/changes/learn-from-failures/specs/failure-learning/spec.md
- openspec/changes/learn-from-failures/specs/hook-runtime/spec.md
- openspec/changes/learn-from-failures/specs/decision-capture/spec.md

**Where it stands:**

The plan is done and waiting for them to review it. Nothing is implemented. Task 1.1 is a spike that confirms the hook fields before any coding.
