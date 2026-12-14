## Their words

/openspec-archive-change rule-retirement

(Answer to my question about spec sync, picked from the options I offered: "Sync now (Recommended)")

## What I did

- I checked the change (artifacts done, 18/18 tasks) and asked whether to sync the specs first. My question said the new spec has 10 requirements; it has 11.
- I merged the delta specs into openspec/specs with a small script, checked the merged requirements match, and ran `openspec validate --specs` (6 passed).
- I moved the change to openspec/changes/archive/2026-12-14-rule-retirement.
- I used no helper agents. I did not commit.

## Files changed

- openspec/specs/{decision-capture,memory-store,secret-redaction}/spec.md
- openspec/specs/rule-retirement/spec.md (new)
- openspec/changes/rule-retirement/ moved to openspec/changes/archive/2026-12-14-rule-retirement/

## Where it stands

Done. Code and specs are not committed, waiting for them.
