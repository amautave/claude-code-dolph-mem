## Their words

/openspec-apply-change instruction-hygiene

## What I did

- I implemented all 15 tasks of the instruction-hygiene change: the related-rule check on save with `replaces`/`distinct`, the 400-character cap, the tidy command and skill, the approval rule, the session-start size note, and tests. No helper agents.
- I ran the live tests with `./try-plugin` in a throwaway git project outside this repo (nested `claude -p` runs).
- In the live test with no shared word, Claude first replaced the old rule without asking. I tightened the remember skill; three reruns asked and saved nothing.
- In the contradiction test, Claude sent `replaces:` on the first call, so the refusal list did not show in that run.
- The merge in the tidy test lost the old rules' reason, so I added "keeping their why" to the tidy skill. I did not rerun the live test after that line.
- While I worked, `design.md` gained sections and a work-log entry appeared that I did not write. I left them as they were and only appended my test results under Risks.

## Files changed

- solution/scripts/lib/hygiene.js, solution/scripts/tidy.js, solution/skills/tidy/SKILL.md (new)
- solution/scripts/remember.js, solution/scripts/hook.js, solution/scripts/lib/rules.js, solution/scripts/lib/fields.js, solution/scripts/lib/approve.js, solution/skills/remember/SKILL.md
- solution/tests/hygiene.test.js, tidy.test.js (new); approve, failures, hook, remember, rules tests
- openspec/changes/instruction-hygiene/tasks.md, design.md; openspec/config.yaml

## Where it stands

Done: 15/15 tasks, 123/123 tests pass, `./check` has one FAIL (README, expected until change 9). Not committed. Waiting for their review before archiving.
