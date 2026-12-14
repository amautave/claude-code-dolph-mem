# Proposal

## Why

Job served: **know when a rule stops applying**. Rules can carry an `until`, but nothing reads it: "leave the checkout page alone until the redesign is merged" stays an order forever. Nothing notices either when a rule points at code that has moved or been deleted. This is change 4 of the plan. It only needs the store (1), capture (2) and the rule folders and globs from scoped recall (3).

## What Changes

- `until` gets checkable kinds, plus free text:
  - `date: YYYY-MM-DD`: met once that date has passed (UTC).
  - `merged: <branch>`: met once the branch is merged into the default branch (local git, no network).
  - `gone: <glob>`: met once no project file matches the glob.
  - `exists: <glob>`: met once a project file matches it.
  - Any other text (`the redesign ships`): Claude judges it.
  The save command refuses a known kind with a bad value, such as `date: next week`.
- At SessionStart the plugin checks every rule:
  - A checkable `until` that is met: the plugin retires the rule on its own and tells Claude which rule was retired and why.
  - A free-text `until`, a `merged:` branch that cannot be found, or a stale rule: the plugin lists it as a proposal. Claude asks the user whether to retire it or keep it.
- A rule is **stale** when its `paths` globs match no file in the project, or when a path written in backticks in its text (`src/legacy/cart.js`) no longer exists.
- Retiring moves the rule to `<project>/.claude/dolph/retired/<id>.md`, with `retired_at` and `retired_why` added. Claude Code does not load that folder and the plugin never shows its rules. The file stays in git and can be moved back by hand.
- New `retire` skill (`/dolph-mem:retire`) and `scripts/retire.js` command. They retire a rule by id, or record that the user chose to keep it. A kept rule is not proposed again until its text, `paths` or `until` changes. The skill and command run without a permission prompt, like `remember`.
- The `remember` skill explains the `until` kinds.

Out of scope:
- Retiring rules that never matter (an extension idea): not planned.
- Merging or replacing duplicate and contradicting rules: change 6 (instruction-hygiene).
- Finding where moved code went. The proposal says what is missing, and Claude can search for it.
- Restoring a retired rule through a command. It is a manual move back.
- Any model call. Checks are plain git, date and file-list lookups. Free-text conditions are judged by Claude in the session.

## Capabilities

### New Capabilities
- `rule-retirement`: checking `until` conditions and stale references, retiring rules automatically or by proposal, the retired folder, the retire command and skill, and kept-rule tracking.

### Modified Capabilities
- `memory-store`: the `until` format; rule ids unique across the active and retired folders.
- `secret-redaction`: the write path also allows `<project>/.claude/dolph/retired/`.
- `decision-capture`: the save command rejects a malformed checkable `until`; the remember skill explains `until`; the permission approval also covers the retire skill and command.

## Impact

- New `solution/scripts/lib/retire.js` (condition checks, stale checks, retire and keep) and `solution/scripts/retire.js` (command).
- New `solution/skills/retire/SKILL.md`; `solution/skills/remember/SKILL.md` updated.
- `solution/scripts/hook.js` SessionStart; `lib/rules.js` (until validation, retired folder, id check); `lib/write.js` (allow-list); `lib/approve.js`.
- `.dolph/state.json` gains a `kept` map (rule id and a short hash only).
- SessionStart runs a few local `git` commands with short timeouts. Each one fails open.
- Tests in `solution/tests/`. No new dependencies, no network.
