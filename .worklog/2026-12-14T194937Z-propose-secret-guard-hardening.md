**Their words:**

/openspec-propose secret-guard-hardening

**What I did:**

- I read the current redaction code (`redact.js`, `write.js`, `state.js`, `rules.js`, `claudemd.js`, `hook.js`), the `secret-redaction` spec, and what earlier changes left for change 8.
- I found five gaps: no sweep of files already on disk; Claude can Write/Edit rule files directly; only root `.env` files are read; hook output to Claude is not redacted; no end-to-end test with planted secrets.
- I created the OpenSpec change `secret-guard-hardening` with proposal, a delta spec for `secret-redaction`, design and tasks.
- My first spec made an existing requirement too long for `--strict`, so I moved the new token shapes into their own ADDED requirement. `openspec validate --strict` passes now.
- Planning only. I did not change any code.

**Files changed:**

- openspec/changes/secret-guard-hardening/.openspec.yaml
- openspec/changes/secret-guard-hardening/proposal.md
- openspec/changes/secret-guard-hardening/specs/secret-redaction/spec.md
- openspec/changes/secret-guard-hardening/design.md
- openspec/changes/secret-guard-hardening/tasks.md

**Where it stands:**

Waiting for them. The plan is ready for review; implementation starts when they ask to apply it.
