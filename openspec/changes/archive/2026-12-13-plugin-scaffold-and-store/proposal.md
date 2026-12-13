# Proposal

## Why

Every later change (capture, scoping, retirement, failures, hygiene, enforcement) reads and writes the same memory, and each one could leak a secret into a file that survives the session. A stored secret scores 0. So before any job is built, the plugin needs one place where memory lives, one format for it, and one write path that redacts secrets every time.

This change serves the **basis** for all six jobs and the **"never keep a secret"** hard constraint. It also makes the plugin load cleanly under `./try-plugin` (only the plugin and the project's own `CLAUDE.md` and `.claude/`).

## What Changes

- Folder layout inside `solution/`: `hooks/hooks.json`, `scripts/` (Node, no npm dependencies), `tests/`.
- Hook wiring for SessionStart, UserPromptSubmit, PreToolUse, PostToolUse and Stop. Each hook runs a Node script that does nothing yet and never breaks the session (fails open, exits 0, no output).
- Rule file format: one markdown file per rule at `<project>/.claude/rules/dolph/<id>.md`, with native `paths:` frontmatter for folder scope and a `dolph:` block for id, said_by, said_at, why, until, match, enforce.
- A plugin-owned block in the project's `CLAUDE.md`, between `<!-- dolph:start -->` and `<!-- dolph:end -->`, for project-wide lines. Text outside the block is never touched.
- Local state at `<project>/.dolph/state.json` (break counters, failure log), kept out of git by a `.dolph/.gitignore` the plugin writes.
- One redacting write path: every byte the plugin persists goes through it. It masks known token shapes and the values found in the project's `.env*` files, and refuses to write outside the three memory locations.
- A test harness on Node's built-in test runner (`node --test`), with tests for the store and the redaction.

## Capabilities

### New Capabilities
- `memory-store`: where project memory lives and its formats: rule files, the `CLAUDE.md` block, local state; reading and writing them.
- `secret-redaction`: the guarantee that nothing the plugin persists holds a secret, enforced at the single write path.
- `hook-runtime`: which hook events the plugin registers and how every hook behaves on success and on error.

### Modified Capabilities
None (no specs exist yet).

## Out of scope

- Deciding *what* to remember, `/remember` skill, decision-spotting prompt hook, start-of-session index: **capture-decisions** (2).
- Injecting rules by folder, task or moment: **scoped-recall** (3).
- Evaluating `until:` and stale references: **rule-retirement** (4).
- Failure log content and lesson writing: **learn-from-failures** (5).
- Duplicate and contradiction checks, `/tidy`, size limits: **instruction-hygiene** (6).
- Break counting and blocking: **enforce-repeated-breaks** (7).
- Sweeping already-stored files and extra secret shapes beyond the base set: **secret-guard-hardening** (8).
- README, marketplace polish, demo: **docs-and-packaging** (9).

## Impact

- New files under `solution/` only (`hooks/`, `scripts/`, `tests/`); `solution/.claude-plugin/plugin.json` gets a better description.
- In a target project, the plugin may create `.claude/rules/dolph/`, `.dolph/` and the `CLAUDE.md` block. This change adds the write path; no hook writes anything yet.
- Requires Node (v18+ for `node --test`); no npm dependencies.
