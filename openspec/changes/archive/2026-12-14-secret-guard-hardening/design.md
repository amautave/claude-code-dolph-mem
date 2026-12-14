# Design

## Context

All plugin writes go through `safeWrite` in `solution/scripts/lib/write.js`. It confines targets to the memory locations and runs `redact(text, root)` from `lib/redact.js`. `rules.save`, `state.write`, `retire` and `failures` also redact each string before serialising, so quoting cannot hide a value. A test in `tests/guards.test.js` keeps `write.js` the only module that changes files.

`redact.js` builds a redactor per call: it reads `.env*` values in the project root only (longest first, held in memory), then applies token regexes, bearer and URL-credential masks, and secret-named assignments. An unreadable `.env` throws, so the write is refused.

`hook.js` is one entry for all six hooks. It prints `hookSpecificOutput` JSON, or nothing on any error.

What is missing is listed in the proposal: no sweep of files on disk, direct `Write`/`Edit` into memory folders, nested `.env` files, unredacted hook output, a narrow token set, no end-to-end test.

## Goals / Non-Goals

**Goals:**
- No secret stays in a plugin-owned file longer than one turn, whoever put it there.
- No secret the plugin can recognise reaches Claude through hook output.
- Values from `.env` files in common monorepo layouts are masked.
- One test proves that every entry point keeps planted secrets out of every stored file.

**Non-Goals:**
- Entropy-based or model-based detection.
- Cleaning files the plugin does not own (user `CLAUDE.md` lines, source files, Claude Code transcripts).
- Blocking Bash commands that write into memory folders.

## Decisions

### What this change writes, and where

It writes no new kind of file. The sweep rewrites existing owned files in place: `.claude/rules/dolph/*.md`, `.claude/dolph/rules/*.md`, `.claude/dolph/retired/*.md`, `.dolph/state.json` and the plugin block of `CLAUDE.md`. Every rewrite goes through `safeWrite`, so confinement and redaction are the same as for any save. `.env` values are never written: the redactor holds them in memory for one hook run.

### Sweep (`lib/sweep.js`)

`sweep(root)` builds one redactor (one `.env` walk) and returns the number of files it rewrote.

- **Rule files** (all three folders, every `*.md`): parse with `rules.parse`. Clean every string field (text, paths, each field in `FIELDS`) with the redactor. If no field changed and `redact(fileText) === fileText`, skip. Otherwise write `serialize(cleaned)` back through `safeWrite` to the same path. A file that does not parse (hand-written) is redacted as raw text and written back if it changed.
- **A secret in the id or file name**: the file cannot keep its name. The sweep writes the cleaned rule under a fresh id (slug of the cleaned text, as `save` does for a new rule) and removes the old file with `safeRemove`.
- **State**: read the raw file. Run `state.read`, then compare `state.write`'s output against the raw text in memory; write only if it differs. State that does not parse is left alone (it holds only plugin data, and `state.read` already treats it as empty).
- **CLAUDE.md block**: `claudemd.readBlock`, clean each line, call `writeBlock` only if a line changed. `writeBlock` already leaves the user's text untouched.
- **Clean files are not touched**, so modification times and git status stay quiet.
- **Failure**: if the redactor cannot be built (unreadable `.env`), the sweep throws before touching anything. The hook catches it and carries on.

Alternative considered: run the sweep only at SessionStart. Rejected: a secret written by a Bash `echo` in turn 1 would sit on disk (and could be committed) for the rest of the session. Stop runs once per turn and owned files are few, so the cost is small.

Alternative considered: a PostToolUse sweep after every tool call. Rejected: it runs dozens of times a turn, for the same guarantee Stop gives one turn later.

### Hook wiring (`hook.js`)

- `SessionStart`: `sweep.sweep(root)` first, before the retire check, so later steps read clean files. If it cleaned any, add one line to the context: `dolph-mem: cleaned secrets from N stored files.` No file names or values.
- `Stop`: `sweep.sweep(root)` first, in its own `try`, then the existing lesson logic. Sweep failure never blocks the lesson or the stop.
- `PreToolUse`: after the self-approval check and before the scoped-rule checks, the edit guard runs.

### Edit guard

For `Write` (`content`), `Edit` (`new_string`), `MultiEdit` (each `edits[].new_string`) and `NotebookEdit` (`new_source`): if the target path is a memory location and `redact(text) !== text` for any new text, deny with: `dolph-mem: this would store a secret in a memory file. Save rules with the remember command, which masks secrets, or leave the value out.` The reason never quotes the text.

The memory-location test is shared with `write.js`: split its `allowed` into a non-throwing `isMemoryPath(root, rel)` and the throwing check, so the two can never disagree. A path counts as a memory path when it is inside one by name or by where it resolves, so a dangling link or a linked `CLAUDE.md` does not get past the guard. Writes still go by the resolved path only.

`CLAUDE.md` is a memory location, so a `Write` to it that holds a secret is denied even outside the plugin block. That is wanted: the file is committed.

If the redactor cannot be built (unreadable `.env`), the guard denies the edit into a memory location, matching the write path, which would refuse it too.

### Hook output redaction

At the single print in `hook.js`, serialise the output with a `JSON.stringify` replacer that runs each string through the redactor of `projectRoot(input)`. Strings are cleaned before escaping, as in `state.write`. If building the redactor throws, context is not printed (the hook already fails open with no output), but a deny is still sent with one fixed reason that carries no data. Without that, an unreadable `.env` would silently lift the edit guard and every block from repeated breaks.

Lists in hook output are `- <id> — <text>`, not `- <id>: <text>`: ids are slugs of the text, so `never-commit-secrets: Never` read as a secret assignment and the word after it was masked.

### Nested `.env` walk (`redact.js`)

Replace the root `readdirSync` with a breadth-first walk:
- depth 0 is the root; read folders down to depth 3;
- use `readdirSync(dir, { withFileTypes: true })`; descend only into real directories (symlinked folders are not followed, so no loops);
- skip `.git`, `node_modules`, every folder whose name starts with `.`, and `vendor`, `dist`, `build`, `target`, `venv`, `__pycache__`, `coverage`;
- stop after 2,000 folders, so a huge tree cannot run past the 10-second hook timeout;
- files matched as today (`.env`, `.env.*`, not the template suffixes). A `.env` that is a folder is skipped; any other read error throws, as today.

An unreadable folder during the walk (permission denied) is skipped. Only an unreadable `.env` file throws.

Alternative considered: ask git for ignored files named `.env*`. Rejected: needs a git repo, and the hook would run git on every write.

### Wider token set

Added to `TOKENS` in `redact.js`, each with a word boundary and a minimum length to avoid false hits:
- `hf_[A-Za-z0-9]{30,}`
- `glpat-[A-Za-z0-9_-]{20,}`
- `SG\.[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}`
- `dop_v1_[a-f0-9]{64}`
- `shp(at|ss|ca|pa)_[a-fA-F0-9]{32}`
- `ya29\.[A-Za-z0-9_-]{20,}`
- `SK[0-9a-fA-F]{32}`
- `Basic` authorization: like `BEARER`, keep `Basic ` and mask a base64 value of 8 or more characters, only when preceded by `Authorization:` (plain "basic" is common English).

Entropy detection stays out (see non-goals): it flags commit ids, hashes and rule ids.

### Canary test (`tests/canary.test.js`)

Fake secrets are assembled at run time (as in `tests/helpers.js`) so `./check` does not flag the repo. Add the new shapes to `fake`.

1. Make a project with a git folder, `.env`, `apps/api/.env.local` and a nested value, each with a distinct value.
2. Drive `hook.js` with each event, with secrets in the prompt, Bash command, Bash error and tool input; run `remember.js` with secrets in text, why and paths; run `break.js`, `retire.js` and `tidy.js`.
3. Write a rule file by hand with a secret (as a Bash `echo` would), then run Stop.
4. Walk every file under the project except the `.env*` files and assert that none contains any planted value. Also assert no hook stdout contained one.

## Risks / Trade-offs

- [Sweep rewrites a hand-formatted rule file into the plugin's format] → only when it held a secret; clean files are never touched.
- [Over-masking: a new shape hits a non-secret] → patterns need fixed prefixes and minimum lengths; the look-alike scenario is a test.
- [Edit guard false positive, e.g. `API_KEY=<your key>` written into CLAUDE.md] → the deny reason says how to proceed; the remember command masks and saves.
- [An unreadable nested `.env` now refuses all writes] → same fail-closed rule as the root `.env`; the folder skip list keeps dependency fixtures out.
- [The walk misses a `.env` deeper than 3 levels or past 2,000 folders] → known token shapes and secret-named assignments still apply; stated as a limit.
- [Hook output redaction hides a value Claude needed] → only values that look secret are masked, and Claude should not see them in rules anyway.
- [Stop sweep adds time to each turn] → one `.env` walk plus reading a few small files; clean files are not written.
