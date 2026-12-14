# Split model assist into its own change

**Their words:**
Let's move the model assist into its own hange. Since it carries the most risk.

**What I did:**
I created the OpenSpec change `opt-in-model-assist` and moved the `model-assist` spec delta into it with `git mv`. I also moved the "No network" requirement from the hook-runtime delta.
From `sharper-recall-and-learning` I removed the model-assist parts:
- proposal: a bullet, the new capability, the Impact items
- design: decisions 7 and 8, the model risks, the guards context
- tasks: spike 1.3, section 5, the model part of 6.2
I renumbered the remaining tasks. I also dropped the "archive docs-and-packaging first" follow-up, because that change is already archived.
I wrote a proposal, design and tasks for the new change. They include my earlier review points on latency, the child process loading other plugins, `env` reaching hooks, and rejected pairs marked as offered. I added one scenario for that last point to the model-assist spec.
Both changes pass `openspec validate`.
The other review fixes for `sharper-recall-and-learning` (pipe stripping, subagent queue, repeated-failure wording) are not applied: they did not confirm them.

**Files changed:**
- openspec/changes/sharper-recall-and-learning/proposal.md
- openspec/changes/sharper-recall-and-learning/design.md
- openspec/changes/sharper-recall-and-learning/tasks.md
- openspec/changes/sharper-recall-and-learning/specs/hook-runtime/spec.md
- openspec/changes/sharper-recall-and-learning/specs/model-assist/spec.md (moved)
- openspec/changes/opt-in-model-assist/ (new: .openspec.yaml, proposal.md, design.md, tasks.md, specs/model-assist/spec.md, specs/hook-runtime/spec.md)

**Where it stands:** Split done, not committed. Waiting for them to decide on the remaining review fixes for `sharper-recall-and-learning`.
