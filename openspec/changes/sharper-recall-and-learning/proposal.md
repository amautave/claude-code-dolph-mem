# Proposal

## Why

Real `./try-plugin` runs for the docs showed three gaps in **learn from failures**: a pipe hides a failure, the lesson prompt asks to block the command that works, and unrelated commands get paired. Earlier changes also left work for later: **scope** (task rules never reach subagents, regex misses), **learn** (noisy pairs, commands that keep failing), and a `CLAUDE.md` block that is specified but never written (**keep instructions clean**). This change takes them together in the next cycle.

## What Changes

- A failure hidden by `| tail`, `| head` or `| tee` is logged when the output carries an unmistakable failure marker. A spike comes first; if no signal without false alarms exists, this stays a documented limit.
- When the fix runs the failed command again, the Stop hook asks for a reminder only, never a `forbid`.
- Commands that only read, git reads included, are neither logged as failures nor counted as fixes.
- A command that failed 3 times with no success is offered once as a reminder lesson.
- Task (`prompt:`) rules reach a subagent whose task matches them. Folder rules in subagents are checked live.
- Optional model assist, **off by default**, through the user's own `claude`: judge which task rules apply when regex finds none, and drop failure pairs that are not lessons.
- **BREAKING** (spec only): the plugin-owned `CLAUDE.md` block is removed. No version ever created it; project-wide rules already load from `.claude/rules/dolph/`. The plugin no longer writes `CLAUDE.md` at all.

Out of scope:
- `edit:` blocks that Bash writes can bypass (`sed -i`, `cat >`) and secrets of unknown shape outside `.env`: not selected for this cycle; no change is planned yet.
- Proposing edits to the user's own `CLAUDE.md` lines; failures of tools other than Bash; a plugin icon. No change is planned yet.
- A model call that saves, edits or retires a rule by itself.

## Capabilities

### New Capabilities
- `model-assist`: optional model judgement for rule relevance and lesson filtering: opt-in, fail-open, explained.

### Modified Capabilities
- `failure-learning`: hidden pipe failures, no block for a working command, reading commands, repeated failures.
- `scoped-recall`: task rules in subagents.
- `hook-runtime`: SubagentStart registered; the no-network rule names the one opt-in exception.
- `memory-store`: the `CLAUDE.md` block is removed.
- `secret-redaction`: write targets, sweep and user text no longer mention the block.

## Impact

- `solution/scripts` (`hook.js`, `lib/failures.js`, `lib/recall.js`, `lib/write.js`, `lib/sweep.js`, new `lib/model.js`, `lib/claudemd.js` deleted), `solution/hooks/hooks.json`, `solution/skills/remember/SKILL.md`, `solution/tests`.
- `README.md`, `docs/story.md`, `docs/demo/replay.js`, `openspec/config.yaml` context.
- Constraints touched: no hidden network or model call (opt-in, documented), never persist a secret.
- Depends on `docs-and-packaging` being archived and committed first.
