**Their words:**

/openspec-archive-change capture-decisions

(Answer to my sync question: "Sync now (Recommended)")

**What I did:**

- I checked the change: 4/4 artifacts and 10/10 tasks were done, and the archive name was free.
- They chose to sync the specs. I created `openspec/specs/decision-capture/spec.md` with the change's 9 requirements. I replaced the "Project root resolution" requirement in `openspec/specs/memory-store/spec.md` with the new version.
- `openspec validate --specs --strict` passed for all 4 specs.
- I moved the change to `openspec/changes/archive/2026-12-14-capture-decisions/`.
- `scoped-recall` now validates with no archive warning.

**Files changed:**

- openspec/specs/decision-capture/spec.md (new)
- openspec/specs/memory-store/spec.md
- openspec/changes/capture-decisions/ moved to openspec/changes/archive/2026-12-14-capture-decisions/

**Where it stands:**

Done. Task 1.1 of scoped-recall (archive capture-decisions) is done by this; its box is not ticked yet.
