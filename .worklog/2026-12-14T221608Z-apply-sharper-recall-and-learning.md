## Their words

`/model sonnet`

`/compact`

`/openspec-apply-change sharper-recall-and-learning`

Answer to my question about the four plan fixes, picked from the options I offered: "Apply all four (Recommended)"

## What I did

I did all of this myself; no helper agents. The live checks started separate headless Claude sessions through ./try-plugin (Haiku and Sonnet) on throwaway projects I created under /Users/Shared and deleted afterwards.

- Ran the two spikes (piped failure payload, subagent hooks). Both go.
- Before writing code, asked about four plan fixes; applied them to the change's proposal, design, specs and tasks. I also split one long requirement into two.
- Implemented: reading commands and git reads are not failures or fixes; no `forbid` when the fix reruns the failed command; offer after 3 failures; piped failures logged and pipe tails cut from commands; task rules for subagents (SubagentStart); removed lib/claudemd.js and its tests, so the plugin no longer writes CLAUDE.md.
- Live checks: a subagent got a folder rule and a task rule; a piped failing test became a reminder lesson with no `forbid`.
- Updated README.md, docs/story.md and openspec/config.yaml. In the story I removed one line of a quoted Claude reply that described the old behavior and replaced it with my own plain sentence.
- Last runs: 170 tests pass, plugin validates, replay exits 0, openspec validate passes, ./check has no FAIL and one WARN (worklog entries not committed).

## Files changed

README.md, docs/story.md, openspec/config.yaml, openspec/changes/sharper-recall-and-learning/ (proposal.md, design.md, tasks.md, apply-notes.md, specs/failure-learning, specs/scoped-recall), solution/hooks/hooks.json, solution/scripts/hook.js, solution/scripts/lib/ (failures.js, recall.js, sweep.js, write.js, claudemd.js deleted), solution/skills/remember/SKILL.md, solution/tests/ (failures, hook, sweep, write tests; claudemd.test.js deleted)

## Where it stands

Done: 14 of 14 tasks. Nothing committed. Not checked live: a denied Agent launch, a launch without subagent_type, and the 3-failures offer.
