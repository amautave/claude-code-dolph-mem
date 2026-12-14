# Track shown rules per main conversation and subagent

## Their words

> There is a risk, update the tracking approach from session id to session plus agent it. Apply and also update artifacts.

## What I did

I did the work myself. I updated proposal, design, scoped-recall spec and tasks, then the code (`contextOf` in recall.js, pruning by session, hook.js) and two tests. I ran a nested Claude under `./try-plugin` with a subagent: the subagent was held on its own. 72 tests pass; change validates.

## Files changed

- solution/scripts/lib/recall.js, solution/scripts/hook.js
- solution/tests/hook.test.js, solution/tests/recall.test.js
- openspec/changes/scoped-recall/ (proposal.md, design.md, specs/scoped-recall/spec.md, tasks.md)

## Where it stands

Done, 19/19 tasks. Not committed or archived. Waiting for their review.
