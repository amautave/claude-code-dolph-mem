## Their words

> /openspec-archive-change instruction-hygiene

Answer to my question on how to archive:

> Sync now (Recommended)

## What I did

I checked the change (artifacts complete, 15/15 tasks) and asked whether to sync the specs. After the answer I merged the delta specs into the main specs with a short script, checked that each delta requirement is in the main spec, ran `openspec validate --specs` (8 passed, 2 warnings for long requirement text in decision-capture), and moved the change to the archive. I did not run the code tests. No helper agent was used. Nothing was committed.

## Files changed

- openspec/specs/decision-capture/spec.md
- openspec/specs/instruction-hygiene/spec.md (new)
- openspec/changes/instruction-hygiene/ moved to openspec/changes/archive/2026-12-14-instruction-hygiene/

## Where it stands

Done.
