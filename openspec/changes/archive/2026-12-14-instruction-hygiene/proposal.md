# Proposal

## Why

Job served: **keep instructions clean**. Today the save command adds every rule it gets. If Claude does not notice that a rule on the same topic exists, the project ends up with two rules that say the same thing, or worse, two that say opposite things ("use npm" and "use pnpm"). Both load, and Claude has to guess. Rules can also grow long, and project-wide rules load in every session, so their total size costs context forever. This is change 6 of the plan. It needs the store (1), capture (2) and the retired folder from retirement (4).

## What Changes

- **Related rules are shown before saving, and Claude judges them.** The plugin does not decide what is a duplicate or a contradiction: the Claude in the session does, as it already knows the conversation. Before writing a new rule, the save command looks for active rules that share a topic word with it (a loose, plain string filter). When it finds any, it refuses once, writes nothing, and lists up to 5 of them with their text. Claude reads them and saves again with its judgment:
  - `id: <id>`: same rule, update it (as today).
  - `replaces: <id>`: the new rule replaces the old one (a duplicate or a contradiction). The old one is retired. The line can repeat, to merge several rules into one.
  - `distinct: yes`: every listed rule is about something else. Save as a new rule.
  So a duplicate or a contradiction is never appended without a judgment. The cost is one extra save call when a candidate exists.
- **Replaced rules go to the retired folder.** They move to `.claude/dolph/retired/<id>.md` with `retired_why: replaced by <new id>`, the same way as change 4. History stays in git.
- **Rule text is capped at 400 characters.** The save command refuses longer text and asks for a shorter rule.
- **Size nudge at SessionStart.** When project-wide rules exceed 20 rules or 4,000 characters in total, the session start tells Claude to suggest `/dolph-mem:tidy` to the user. Nothing is cut automatically.
- **New `tidy` skill (`/dolph-mem:tidy`) and `scripts/tidy.js` command.** The command only reads. It lists pairs of related rules (same filter), rules over the length cap, and the totals against the limits. The skill has Claude judge each pair, propose merges, rewrites and retirements to the user, and apply only what the user approves, with the remember and retire skills. The tidy command runs without a permission prompt.
- The `remember` skill explains `replaces` and `distinct`, and what to do when the save is refused.

Out of scope:
- A contradiction worded with no shared topic word ("use yarn" against "install with pnpm only"). The filter does not list it. The remember skill asks Claude to check the rules it already has in context before saving.
- A separate model call (such as Haiku from the save command) to judge or find related rules. Considered and set aside: it needs auth and network under `./try-plugin`, slows every save, and knows less than the Claude in the session. Possible later improvement, not planned.
- Lines in the user's own `CLAUDE.md`, outside the plugin block. They are the user's text and are never edited. Tidy may point out a duplicate but never changes it.
- Rules that are broken repeatedly, and `enforce: block`: change 7 (enforce-repeated-breaks).
- Sweeping already-stored files for secrets: change 8 (secret-guard-hardening).
- README text on hygiene: change 9 (docs-and-packaging).
- Any model call by the plugin. Finding candidates is a plain string check. Claude decides in the session whether they are duplicates, contradictions or distinct.

## Capabilities

### New Capabilities
- `instruction-hygiene`: related rules shown on save for Claude to judge, the three answers (`id`, `replaces`, `distinct`), replacing rules into the retired folder, the text length cap, the SessionStart size nudge, and the read-only tidy command and skill.

### Modified Capabilities
- `decision-capture`: the save command accepts `replaces` and `distinct`; the remember skill explains them; the permission approval also covers the tidy skill and command.

## Impact

- New `solution/scripts/lib/hygiene.js` (topic words, related rules and pairs, size totals), `solution/scripts/tidy.js` (report command) and `solution/skills/tidy/SKILL.md`.
- `solution/scripts/remember.js` (new fields, related-rule check, replace), `solution/scripts/lib/rules.js` (length cap), `solution/scripts/hook.js` SessionStart (size nudge), `solution/scripts/lib/approve.js`, `solution/skills/remember/SKILL.md`.
- No new state. Replaced rules use the retired folder from change 4.
- Tests in `solution/tests/`. No new dependencies, no network, no model call.
