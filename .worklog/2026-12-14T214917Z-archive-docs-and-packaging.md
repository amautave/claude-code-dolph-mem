**Their words:**

/openspec-archive-change docs-and-packaging

**What I did:**

- I ran `openspec list --json`. The project root is this repo. The change `docs-and-packaging` showed 15 of 15 tasks complete.
- I ran `openspec status --change docs-and-packaging --json`. All artifacts are done or skipped. The `specs` artifact is skipped and has no delta specs, so there was no sync step.
- I ran `openspec instructions archive --change docs-and-packaging --json`. It returned no blocking issues.
- I checked that `openspec/changes/archive/2026-12-14-docs-and-packaging` did not exist. Then I moved `openspec/changes/docs-and-packaging` to that path. `.openspec.yaml`, `apply-notes.md`, `design.md`, `proposal.md` and `tasks.md` moved with it.
- I ran `openspec list --json` again. Only `sharper-recall-and-learning` is still active.
- I did not sync any main specs, because the change had no delta specs.

**Files changed:**

- `openspec/changes/docs-and-packaging/` moved to `openspec/changes/archive/2026-12-14-docs-and-packaging/`

**Where it stands:** done. The change is archived. No tasks were left incomplete and no artifacts were missing.
