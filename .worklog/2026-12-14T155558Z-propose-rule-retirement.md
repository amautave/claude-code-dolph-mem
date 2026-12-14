# Propose rule-retirement

**Their words:**
/openspec-propose rule-retirement

(Answers to my three questions: "Checkable kinds + text (Recommended)", "Auto if checked, ask if judged (Recommended)", "Moved to retired folder (Recommended)".)

**What I did:**
- I read the existing specs, the plugin code (rules, recall, hook, approve, remember) and the earlier changes' design and tasks.
- I asked three questions: the form of `until`, what happens when a rule's condition is met, and where retired rules go. They picked the recommended option each time.
- I created OpenSpec change `rule-retirement` with proposal, design, tasks and four delta specs: new `rule-retirement`, and changes to `memory-store`, `secret-redaction` and `decision-capture`.
- `openspec validate rule-retirement --strict` passes. I wrote no plugin code.

**Files changed:**
- openspec/changes/rule-retirement/.openspec.yaml
- openspec/changes/rule-retirement/proposal.md
- openspec/changes/rule-retirement/design.md
- openspec/changes/rule-retirement/tasks.md
- openspec/changes/rule-retirement/specs/rule-retirement/spec.md
- openspec/changes/rule-retirement/specs/memory-store/spec.md
- openspec/changes/rule-retirement/specs/secret-redaction/spec.md
- openspec/changes/rule-retirement/specs/decision-capture/spec.md

**Where it stands:** Planning done. Waiting for them to review it and ask for it to be applied.
