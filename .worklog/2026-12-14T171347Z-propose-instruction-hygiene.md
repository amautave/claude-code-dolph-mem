**Their words:**

/openspec-propose instruction-hygiene

(Answers to my questions: on save "Refuse, name the match (Recommended)"; replace "Move to retired/ (Recommended)"; size limit "Cap + /tidy nudge (Recommended)".)

**What I did:**

- I read the plan in `openspec/config.yaml`, the current scripts, skills and specs, and the archived rule-retirement change as a model.
- I asked three questions on save behavior, how replaced rules are removed, and size limits. They chose the recommended option each time.
- I created the OpenSpec change `instruction-hygiene` and wrote its proposal, two delta specs (new `instruction-hygiene`, modified `decision-capture`), design and tasks. `openspec validate --strict` passes.
- I did not change any code.

**Files changed:**

- openspec/changes/instruction-hygiene/.openspec.yaml
- openspec/changes/instruction-hygiene/proposal.md
- openspec/changes/instruction-hygiene/specs/instruction-hygiene/spec.md
- openspec/changes/instruction-hygiene/specs/decision-capture/spec.md
- openspec/changes/instruction-hygiene/design.md
- openspec/changes/instruction-hygiene/tasks.md

**Where it stands:** Planning done. Waiting for them to review it and ask for the apply step.
