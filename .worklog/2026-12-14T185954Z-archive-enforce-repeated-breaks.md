## Their words

/clear

/openspec-archive-change enforce-repeated-breaks

Answer to my question "Sync before archiving?": Sync now (Recommended)

## What I did

I checked the change: all artifacts done, 14/14 tasks complete. I asked whether to sync the specs, and they chose to sync.
I merged the three delta specs into the main specs with a small script in my scratchpad and checked the merged blocks against the deltas.
`openspec validate --specs` passed 9/9, with two "requirement text is very long" warnings on decision-capture.
I moved the change to the archive. I did not run the code tests and did not commit. No helper agents.

## Files changed

- openspec/specs/decision-capture/spec.md
- openspec/specs/memory-store/spec.md
- openspec/specs/rule-enforcement/spec.md (new)
- openspec/changes/enforce-repeated-breaks/ moved to openspec/changes/archive/2026-12-14-enforce-repeated-breaks/

## Where it stands

Done. The work is still uncommitted.
