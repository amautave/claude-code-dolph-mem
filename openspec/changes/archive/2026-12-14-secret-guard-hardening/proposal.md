# Proposal

## Why

Hard constraint served: **never persist a secret** (a stored secret scores 0). It backs every job, since every job writes memory. Change 1 put all plugin writes through one redacting path, but that path only guards what the plugin itself writes, at the moment it writes it. Four gaps remain:

- A file can hold a secret the write path never saw. Claude can `Write` or `Edit` a rule file directly, a teammate can commit one, or a `.env` value can be added after a rule that mentions it was saved. Nothing checks files already on disk.
- Only `.env` files in the project root are read. Monorepos keep them in subfolders (`apps/api/.env`), and those values are not masked.
- What hooks print to Claude (rules, deny reasons, lesson prompts) is not redacted. Claude Code keeps that text in its transcript.
- The base token set misses common shapes (Hugging Face, GitLab, SendGrid and others), and no test drives a secret through every entry point and then checks every stored file.

This is change 8 of the plan. It builds on the write path (1) and touches what changes 2 to 7 store.

## What Changes

- **Sweep of stored files**: at SessionStart and at Stop, the plugin re-redacts every file it owns (rule files in all three rule folders, retired rules, `.dolph/state.json`, the plugin block of `CLAUDE.md`). A file is rewritten only when redaction changes it, and SessionStart tells Claude how many files were cleaned. The user's own `CLAUDE.md` lines stay byte-identical.
- **Direct edits refused**: the PreToolUse hook denies a `Write`, `Edit`, `MultiEdit` or `NotebookEdit` into a memory location when the new text holds a secret, and points Claude to the `remember` command. The sweep catches other routes (a Bash `echo >`, a `git pull`) within one turn or session.
- **Nested `.env` files**: `.env` and `.env.*` files in subfolders are read too, down to a fixed depth, skipping `.git`, `node_modules`, dependency and build folders, and folders whose names start with a dot.
- **Hook output redacted**: everything a hook prints to Claude goes through the same redactor. If redaction fails, the hook prints nothing.
- **Wider token set**: Hugging Face (`hf_`), GitLab (`glpat-`), SendGrid (`SG.`), DigitalOcean (`dop_v1_`), Shopify (`shpat_`, `shpss_`, `shpca_`, `shppa_`), Google OAuth access tokens (`ya29.`), Twilio API keys (`SK` and 32 hex), and `Authorization: Basic` values.
- **Canary test**: one end-to-end test plants known secrets in `.env` files, prompts, commands, errors and rule text, drives every hook and command, and then asserts that no file under the project except the `.env` files holds any of them.

Out of scope:
- Entropy-based detection of unknown secret shapes. Still rejected: it flags hashes, commit ids and rule ids. A possible later improvement.
- Secrets in the user's own `CLAUDE.md` lines, in Claude Code's own transcripts, or in files the plugin does not own. The plugin only shows less; it does not clean what others store.
- Blocking Bash commands that write into memory locations. The sweep cleans them instead.
- `.env` files below the depth limit, and secret stores other than `.env` files (vaults, keychains, `*.pem` files). Known token shapes still mask what they can.
- README text on what is redacted and where: change 9 (docs-and-packaging).

## Capabilities

### New Capabilities

None.

### Modified Capabilities
- `secret-redaction`: the `.env` requirement reads nested files; new requirements for more token shapes, the sweep of stored files, refusing direct edits that hold a secret, and redacting hook output.

## Impact

- `solution/scripts/lib/redact.js`: nested `.env` walk, new token shapes.
- New `solution/scripts/lib/sweep.js`: list owned files, re-redact, rewrite through `safeWrite` only on change.
- `solution/scripts/hook.js`: sweep at SessionStart and Stop; PreToolUse check on direct edits to memory locations; redact all stdout.
- `solution/scripts/lib/claudemd.js`: read the plugin block so the sweep can rewrite it alone (if not already exposed).
- Tests in `solution/tests/`: redaction, sweep, edit guard, and the end-to-end canary test. No new dependencies, no network, no model call.
