# Implement learn-from-failures

## Their words

- `/clear`
- `/openspec-apply-change learn-from-failures`
- Answer to my question about look-only commands as fixes: "Bar them (Recommended)"

## What I did

- I ran the hook spike under `./try-plugin` on a throwaway project in /private/tmp, partly by driving an interactive session through a pty. I accepted the folder trust dialog for that project, which contained only hooks I wrote. I recorded the results in design.md.
- I asked about one gap (a passing `grep` would count as the fix), they chose to bar look-only commands, and I updated the spec, design and code.
- I found that the design said to cut log text before redacting it, which could store half a secret. I redact first, then cut, and corrected the design.
- I wrote the failure log, pairing, the Stop lesson prompt, the hook handlers, the skill section and tests, and updated openspec/config.yaml.
- I ran the live tests 5.1 to 5.5 with headless `./try-plugin` sessions. In 5.2 Claude used `pnpm test` without trying `npm test`, so I forced the attempt to check the hold. In 5.5 the first run cut the error before the token, so I ran it again.
- I replaced a fake bearer token in the spec that `./check` flagged.
- I removed the throwaway projects. No helper agents.

## Files changed

- solution/scripts/lib/failures.js (new), solution/scripts/hook.js, solution/scripts/lib/recall.js, solution/scripts/lib/approve.js
- solution/hooks/hooks.json, solution/skills/remember/SKILL.md
- solution/tests/failures.test.js (new), solution/tests/hook.test.js
- openspec/config.yaml
- openspec/changes/learn-from-failures/design.md, tasks.md, specs/failure-learning/spec.md

## Where it stands

Done: 13 of 13 tasks, 105 tests pass, the change validates. `./check` still fails on the README, expected until change 9. Not committed; waiting for their review.
