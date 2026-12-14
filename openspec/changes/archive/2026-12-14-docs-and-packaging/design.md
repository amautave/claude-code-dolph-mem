# Design

## Context

- `./check` FAILs only on `README.md` (it still starts with `# Dolph mem`). Plugin validate, secrets scan and work-log checks pass.
- `solution/.claude-plugin/plugin.json` has only name, version `0.1.0` and description. `.claude-plugin/marketplace.json` has owner `Andres Tabares`, source `./solution`, and a placeholder description.
- The remote is `amautave/claude-code-dolph-mem` (GitHub). The judges install with `/plugin install <name> --marketplace <owner>/<repo>` and run it via `./try-plugin`, so the README must not assume the builder's setup.
- Facts the README must state, taken from the code and archived changes:
  - Hooks: SessionStart, UserPromptSubmit, PreToolUse, PostToolUse, PostToolUseFailure, Stop, all `node scripts/hook.js <event>`, 10 s timeout, no npm dependencies.
  - Skills: `remember`, `retire`, `tidy` (scripts `remember.js`, `retire.js`, `tidy.js`, plus `break.js`).
  - Writes: `.claude/rules/dolph/<id>.md` (folder and project rules, loaded by Claude Code), `.claude/dolph/rules/<id>.md` (task and moment rules, shown only by the plugin), `.claude/dolph/retired/<id>.md`, the `<!-- dolph:start -->` / `<!-- dolph:end -->` block of `CLAUDE.md` (committed); `.dolph/state.json` with its own `.dolph/.gitignore` (`*`) (local).
  - The only child process is `git` (local). No network module, no model call (`guards.test.js` asserts it).

## Goals / Non-Goals

**Goals:**
- A README a judge reads once to know what the plugin does, install it, and audit what it writes.
- Install works from the repo marketplace in one step and from a local clone.
- `./check` passes with no FAIL.
- A story that shows every feature at work, readable on GitHub with no setup.
- A replay anyone can run with only Node and git, giving the same files the story shows.

**Non-Goals:**
- A video or recordings; pushing, publishing, submitting.
- Changing any hook, script, skill or test.
- Full reference docs per field: the skills already hold them; the README links there.

## Decisions

1. **README replaces the brief at the root.** `./check` reads the root file; the brief is in git history. Order: one-line pitch, the six jobs (one short "what you see" paragraph each), install, what it writes where (table: path, what, committed or local, loaded by), rule file example, skills, privacy (secrets, network, model calls), how it works (hook table), tests, limits, extensions. Alternative: a short root README linking to `solution/README.md`. Rejected: judges look at the root, and one file is easier to keep true.
2. **Install section gives three ways**: `/plugin marketplace add amautave/claude-code-dolph-mem` then `/plugin install dolph-mem@dolph-mem`; the hand-in form `/plugin install dolph-mem --marketplace amautave/claude-code-dolph-mem`; and `claude --plugin-dir /path/to/solution` (or `./try-plugin`) from a clone. Needs: Node 18+ and git on PATH. Each is tried before it is written down (tasks 4.x); a form that fails is dropped from the README, not documented.
3. **Manifest fields**: `version: 1.0.0`, `author: { name: "Andres Tabares" }`, `repository`/`homepage` to the GitHub URL, `license: "MIT"`, `keywords` (memory, rules, hooks, claude-md). No email: it is private. `claude plugin validate solution` must still pass; a field it rejects is left out.
4. **MIT LICENSE at the root.** The repo must be public and installable; a license makes reuse clear. Confirmed by the user.
5. **Story in `docs/story.md`, linked from the README.** The README stays a reference; the story shows the features working together. Project: `tasklist-api`, made up, with `src/api/`, `src/legacy/checkout/`, `migrations/` and a `.env` holding a made-up value, so no client code appears. Days:
   - Day 1, Remember: "we use pnpm, never npm: the lockfile breaks" (who, when, why, `forbid: bash:`); "when writing migrations, always add a down step" (`match: prompt:`); "don't touch `src/legacy/checkout` until `redesign` is merged" (`paths` and `until: merged: redesign`).
   - Day 2, Scope: new session index; an edit in `src/api/` gets no legacy rule, one in `src/legacy/checkout/` does; a migration prompt brings the task rule; `git push` brings a command rule.
   - Day 3, Learn: `pnpm test` fails (DB down), `docker compose up -d db` then pass; Stop asks for the lesson; next session the lesson shows before the test command.
   - Day 4, Block: `npm install` once gives a reminder, twice turns the rule to `enforce: block`, the third try is denied; the user lifts it.
   - Day 5, Clean: "switch to bun from now on" is refused once for the pnpm rule and saved with `replaces:`; `/tidy` reports a duplicate pair; the size nudge.
   - Day 6, Retire: `redesign` merged, the legacy rule moves to `retired/` at session start; a rule whose folder is gone is proposed, and the user keeps or retires it.
   - Secrets, a side box on each day where it fits: a rule naming the `.env` value is stored as `[redacted]`; a direct Write of a token into a rule file is denied; a token added with `echo >>` is cleaned at Stop.
   Each day: the moment, a transcript excerpt, the file snapshot, and at most one diagram. Mermaid, since GitHub renders it with no image files: one architecture diagram (hooks, skills, the four places written), one rule lifecycle state diagram, sequence diagrams for days 3 and 4. Alternatives: case cards per feature (dry, repeats the README), terminal recordings or screenshots (a video again, go stale). Rejected.
6. **Replay in `docs/demo/replay.js`, Node, no dependencies.** It matches the plugin's language and builds hook JSON without shell quoting. `node docs/demo/replay.js` makes the project in a fresh temp folder (`git init`, the files, a `redesign` branch), then for each day pipes the story's events to `solution/scripts/hook.js <event>` and the save lines to `remember.js`, `break.js`, `retire.js` and `tidy.js`, the same way the tests drive them. It prints Markdown: a heading per day, each hook's output, and each file the plugin wrote or changed. It deletes the temp folder at the end unless `--keep` is given, and exits non-zero if any step fails. What Claude itself does (choosing to save, writing the lesson text) is played by the script with the lines Claude wrote in the real `./try-plugin` run; the story says so. Alternative: bash with heredocs. Rejected: quoting JSON in bash is brittle. Alternative: a test under `solution/tests`. Rejected: it is documentation, not plugin code, and must not ship in the plugin.
7. **Story snapshots come from the replay.** File snapshots in the story are pasted from replay output; transcript excerpts come from the real `./try-plugin` run. Dates and the `said_by` name differ per run; the story notes that.
8. **Every README and story claim is checked against the code.** Paths, field names, limits (400 characters, 20 rules or 4,000 characters, 50 failures, two breaks) and hook names come from `solution/scripts` and the specs in `openspec/specs/`, not from memory.

### What this change writes, where, and how secrets stay out

- It writes only docs, the replay script and manifests in the repo: `README.md`, `LICENSE`, `docs/story.md`, `docs/demo/replay.js`, `solution/.claude-plugin/plugin.json`, `.claude-plugin/marketplace.json`. The plugin's runtime writes are unchanged.
- The replay writes only inside its own temp folder (`os.tmpdir()`), through the plugin's normal redacting write path, and removes the folder unless `--keep` is given. It makes no network or model call.
- Examples use only fake values that do not match `./check`'s secret patterns. The story's `.env` value is a made-up word (`SERVICE_PASS=hunter2-demo`) and tokens in the story are written truncated (`ghp_…`). The replay assembles its fake token at run time from pieces, like `solution/tests/helpers.js`, so no full token sits in the repo, and its output shows it only as `[redacted]`. `./check`'s "no secrets" line must stay PASS.
- No personal path or email in any file. The owner name is already public in `marketplace.json`.

## Risks / Trade-offs

- **README drifts from the code** → claims are checked line by line against scripts and specs (task 1.3); limits are stated once.
- **`/plugin install … --marketplace` syntax differs in the judges' Claude Code version** → document the two-step `marketplace add` form first, which is the documented one; keep the hand-in form as given in the brief.
- **Install from GitHub can't be tested before the repo is public and pushed** → test from the local marketplace path now; the user retests the GitHub form after pushing (listed in the hand-off).
- **Story too long to read** → one screen per day: moment, short excerpt, snapshot, at most one diagram; the README's one-line-per-day list lets a reader jump.
- **Replay drifts from the story or the plugin** → snapshots are pasted from its output; it exits non-zero on any failed step; rerun before hand-in (task 4.4).
- **Replay is mistaken for real Claude behavior** → the story and the replay's header both say Claude's own choices are scripted from a real run.
