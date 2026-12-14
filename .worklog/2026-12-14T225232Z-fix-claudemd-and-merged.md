# Fix CLAUDE.md contradictions and merged: detection

**Their words:**

> fix the CLAUDE.md contradiction and merged: detection issues

**What I did:**

- CLAUDE.md: the remember command now refuses once when a CLAUDE.md line shares a topic word with the new rule, with secrets masked in the output. The tidy report lists such pairs. Both skills tell Claude to remove or update the line with an edit the user approves. The plugin itself still writes no CLAUDE.md.
- merged: a fast-forward of a branch that has its own commits (read from the reflog) now counts, and so does a merge into the local trunk that is not pushed yet.
- Updated two main OpenSpec specs and the README directly, with no OpenSpec change. Added tests; one old expectation (fast-forward is unmet) is now "met".
- Ran the tests (182 pass), the demo replay, and one live ./try-plugin run on a throwaway project in /Users/Shared: Claude saved the pnpm rule and removed the npm line. I then deleted that project.
- Not fixed: squash and rebase merges, a fast-forward that only exists on origin, and stale-path checks or break counting on CLAUDE.md lines.

**Files changed:** README.md, openspec/specs/instruction-hygiene/spec.md, openspec/specs/rule-retirement/spec.md, solution/scripts/lib/hygiene.js, solution/scripts/lib/retire.js, solution/scripts/remember.js, solution/scripts/tidy.js, solution/skills/remember/SKILL.md, solution/skills/tidy/SKILL.md, solution/tests/remember.test.js, solution/tests/retire.test.js

**Where it stands:** done, not committed.
