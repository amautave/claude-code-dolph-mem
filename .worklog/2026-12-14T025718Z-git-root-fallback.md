**Their words:** Apply the fix: find the nearest git root when the variable is missing.

**What I did:** I changed `lib/project.js`: without `CLAUDE_PROJECT_DIR` it now uses the nearest folder with `.git` at or above the current folder, stopping short of the home folder. I added a test, a `memory-store` spec delta to capture-decisions, and updated its proposal, design and tasks. 51 tests pass. A save run from a subfolder of a temporary git repo, with the variable unset, wrote the rule at the repo root. `./check` fails only on the README.

**Files changed:**
- solution/scripts/lib/project.js
- solution/tests/project.test.js
- openspec/changes/capture-decisions/proposal.md, design.md, tasks.md, specs/memory-store/spec.md

**Where it stands:** Done. Nothing is committed.
