**Their words:**

update the artifacts for in-session judging

**What I did:**

- I updated the instruction-hygiene plan so the plugin only finds candidate rules and the Claude in the session judges them. The old plan used a strict word-overlap threshold to decide.
- New filter: a rule is a candidate when it shares at least one topic word. The save is refused once, listing the top 5 candidates, and Claude answers with `id`, `replaces` or `distinct: yes`. Tidy now lists the top 10 related pairs, not groups.
- I added the three-option comparison and the user's choice to design.md, and new scenarios: one shared word, many candidates, distinct with replaces, and a contradiction with no shared word. I also added a try-plugin task that measures how noisy the filter is.
- I checked `failures.skip` and confirmed it already ignores the plugin's own commands, so a refused save is not logged as a failure.
- `openspec validate --strict` passes. No code changed.

**Files changed:**

- openspec/changes/instruction-hygiene/proposal.md
- openspec/changes/instruction-hygiene/specs/instruction-hygiene/spec.md
- openspec/changes/instruction-hygiene/specs/decision-capture/spec.md
- openspec/changes/instruction-hygiene/design.md
- openspec/changes/instruction-hygiene/tasks.md

**Where it stands:** Planning done. Waiting for them to review it and ask for the apply step.
