**Their words:**
/openspec-propose enforce-repeated-breaks

(Answers to my questions: break signal "Both (Recommended)"; threshold "2 breaks (Recommended)".)

**What I did:**
I read the plugin code (hook.js, recall.js, rules.js, state.js, remember.js, capture.js, approve.js) and the existing specs. I asked how a break should be detected and after how many breaks to block. They chose both an automatic `forbid` pattern and user-reported breaks, and blocking after 2.
I created the OpenSpec change `enforce-repeated-breaks` with proposal, design, tasks and three spec deltas: new `rule-enforcement`, modified `memory-store` and `decision-capture`. `openspec validate --strict` passes. No code was changed.

**Files changed:**
- openspec/changes/enforce-repeated-breaks/.openspec.yaml
- openspec/changes/enforce-repeated-breaks/proposal.md
- openspec/changes/enforce-repeated-breaks/design.md
- openspec/changes/enforce-repeated-breaks/tasks.md
- openspec/changes/enforce-repeated-breaks/specs/rule-enforcement/spec.md
- openspec/changes/enforce-repeated-breaks/specs/memory-store/spec.md
- openspec/changes/enforce-repeated-breaks/specs/decision-capture/spec.md

**Where it stands:**
Waiting for them: the plan is ready for review. Implementation starts only when they ask to apply it.
