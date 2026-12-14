# Implement scoped-recall

## Their words

> /openspec-apply-change scoped-recall

## What I did

I implemented the change myself; no helper agents of my own session.
- Spiked the hook behaviour with nested headless Claude runs and a throwaway plugin.
- Added the second rule folder, `match`, `lib/recall.js`, the hook handlers, the skill text, tests, and the config context line.
- Ran nested Claude sessions under `./try-plugin` to check same session, /compact, /clear and a new session. My first runs were in the scratchpad, where Claude Code loads no rules, so I reran them in a temporary folder next to the repo and deleted it.
- Recorded findings in design.md, ticked all tasks, saved one memory note about test locations.
- Tests: 70 pass. `./check`: one FAIL (README, expected until change 9), one WARN (work log not committed).

## Files changed

- solution/scripts/hook.js, remember.js, lib/recall.js, lib/rules.js, lib/write.js, lib/capture.js
- solution/skills/remember/SKILL.md
- solution/tests/ (recall, hook, rules, remember, capture, write)
- openspec/config.yaml, openspec/changes/scoped-recall/design.md, tasks.md

## Where it stands

Done, 17/17 tasks. Not committed or archived. Waiting for their review.
