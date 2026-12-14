## Their words

> /openspec-archive-change learn-from-failures

Answer to my question on how to archive: "Sync now (Recommended)".

## What I did

I checked the change (artifacts done, 13/13 tasks) and asked whether to sync the specs first; they chose to sync.
I merged the delta specs into the main specs with a small script, ran `openspec validate --specs` (7 passed), and moved the change into the archive. No helper agents. I did not commit.

## Files changed

- openspec/specs/decision-capture/spec.md
- openspec/specs/hook-runtime/spec.md
- openspec/specs/failure-learning/spec.md (new)
- openspec/changes/learn-from-failures/ moved to openspec/changes/archive/2026-12-14-learn-from-failures/

## Where it stands

Done. Nothing committed or pushed.
