**Their words:**

/openspec-propose docs-and-packaging

**What I did:**

I read the challenge README, `./check`, `try-plugin`, the plugin manifests and the last archived change. I ran `./check`: its only FAIL is the README still being the challenge brief.
I created the OpenSpec change `docs-and-packaging` and wrote its proposal, design and tasks. Specs are skipped (`skip_specs: true`) because no plugin behavior changes.
The plan: replace the README, finish `plugin.json` and `marketplace.json`, add an MIT LICENSE, write a demo script in `docs/demo.md`, then verify with tests, a local marketplace install, `./try-plugin` and `./check`. I wrote no plugin code.

**Files changed:**

- openspec/changes/docs-and-packaging/.openspec.yaml
- openspec/changes/docs-and-packaging/proposal.md
- openspec/changes/docs-and-packaging/design.md
- openspec/changes/docs-and-packaging/tasks.md

**Where it stands:**

Waiting for them. The plan is done and valid; implementation starts when they ask to apply it.
