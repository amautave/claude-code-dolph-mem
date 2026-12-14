# Proposal

## Why

Hand-in, change 9 of 9. The plugin does all six jobs, but `./check` still FAILs: `README.md` is the challenge brief. The submission needs a README that says what the plugin does, how to install it, and what it writes where, plus an install path from the public repo and a way to show every feature at work. The video is no longer required, so the demo moves into the docs. The hard constraint "explain any network or model call in the README" is also only met once the README says so.

## What Changes

- **README replaced**: the root `README.md` becomes the plugin's own: what it does per job, install (marketplace and `--plugin-dir`), every file it writes and whether it is committed or gitignored, the rule file format, the three skills, what it sends over the network (nothing) and what model calls it makes (none: Claude writes memories in session), how secrets are kept out, tests, limits, and extensions.
- **Manifests finished**: `solution/.claude-plugin/plugin.json` gets a version `1.0.0`, author, repository, license (MIT, with a root `LICENSE` file) and keywords; `.claude-plugin/marketplace.json` gets a real plugin description in place of "My entry for the Dolph mem challenge." Names stay `dolph-mem`.
- **Story**: `docs/story.md`, "A week with dolph-mem". A made-up developer works on a made-up Node app; each day is one session and one group of features (Remember, Scope, Learn, Block, Clean, Retire), with Secrets as a thread through every day. Each day has the moment, a transcript excerpt from a real `./try-plugin` run, the file the plugin wrote, and Mermaid diagrams (architecture, rule lifecycle, sequences for the failure lesson and the break counter). The README links to it, one line per day.
- **Replay script**: `docs/demo/replay.js` builds the same throwaway project in a temp folder and drives the plugin's hooks and commands with the story's inputs, without Claude and without any model call. It prints each day's hook output and the files written, so anyone can rerun the story in seconds, and the story's file snapshots come from its output instead of being typed by hand.
- **Hand-in check**: `./check` passes with no FAIL; the plugin installs from the local marketplace and from `amautave/claude-code-dolph-mem` once pushed.

No plugin behavior changes, so no spec changes (`skip_specs: true`).

Out of scope:
- A demo video or terminal recordings: no longer required, replaced by the story.
- Pushing, making the repo public, and submitting in the hackathons app: the user does these.
- Any new feature or extension. Extensions already built are only documented.
- No later change: this is the last one in the plan.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None. Docs and packaging only.

## Impact

- `README.md` (rewritten), `docs/story.md` (new), `docs/demo/replay.js` (new), `LICENSE` (new), `solution/.claude-plugin/plugin.json`, `.claude-plugin/marketplace.json`.
- No change under `solution/scripts`, `solution/hooks`, `solution/skills` or `solution/tests`. The replay script only calls the plugin's existing entry points (`scripts/hook.js <event>` and the command scripts) as a user of them.
