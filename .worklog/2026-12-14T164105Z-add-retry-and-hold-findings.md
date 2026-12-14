# Add retry and held-once findings to the plan

**Their words:**

Add both findings to the plan.

**What I did:**

- I added two findings to the learn-from-failures plan.
- First: a call held once by the plugin's own scoped recall is not logged as a failure. The filter keys on the deny reason's prefix, shared as a constant with hook.js. The spike task now also checks whether hook denies and user denials reach PostToolUseFailure.
- Second: the same command passing right after it failed, with nothing in between, closes the failure as a retry. It is never offered as a lesson. With commands in between (`make db`), it is still a fix. They didn't choose between saving or skipping flaky retries, so I chose skip and wrote down why in design.md.
- I added spec scenarios, design notes (2b, Decision 7, Risks), unit test cases and a new try-plugin task 5.4, and renumbered the later tasks.
- I also corrected the proposal's pairing bullet, which still described an older "same head" rule that the design had replaced.
- `openspec validate --strict` passes.

**Files changed:**

- openspec/changes/learn-from-failures/proposal.md
- openspec/changes/learn-from-failures/design.md
- openspec/changes/learn-from-failures/tasks.md
- openspec/changes/learn-from-failures/specs/failure-learning/spec.md

**Where it stands:**

The plan is updated and waiting for their review or a request to apply it.
