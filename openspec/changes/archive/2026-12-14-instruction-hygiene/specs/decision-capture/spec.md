# Spec Delta

## MODIFIED Requirements

### Requirement: Saving needs no permission prompt
The PreToolUse hook SHALL approve the `dolph-mem:remember`, `dolph-mem:retire` and `dolph-mem:tidy` skills, a Bash command that only runs the plugin's save script or retire script, fed by a heredoc quoted as `'DOLPH'`, and a Bash command that is exactly the plugin's tidy script with no arguments. It SHALL give no decision for anything else.

#### Scenario: Save without prompt
- **WHEN** in default permission mode Claude saves a decision with the remember skill
- **THEN** the rule file is written and no permission is asked

#### Scenario: Retire without prompt
- **WHEN** in default permission mode Claude retires a rule with the retire skill
- **THEN** the rule is moved to the retired folder and no permission is asked

#### Scenario: Tidy without prompt
- **WHEN** in default permission mode the user runs `/dolph-mem:tidy`
- **THEN** the tidy report is shown and no permission is asked

#### Scenario: Anything added to the command
- **WHEN** the command has text after the closing `DOLPH` line, a second `DOLPH` line, another script path, an unquoted heredoc, or anything after the tidy script path
- **THEN** the hook outputs nothing and the normal permission check applies

#### Scenario: Other tools and skills
- **WHEN** the tool call is any other skill or command
- **THEN** the hook outputs nothing

### Requirement: Save command records who, when and why
The save command SHALL take the rule text, `why`, and the optional `said_by`, `said_at`, `paths`, `match`, `until`, `id`, `replaces` and `distinct` on stdin, one `field: value` per line (`paths` repeated, one glob each; `replaces` repeated, one rule id each), and save one rule through the redacting write path. A missing `said_at` SHALL default to today's UTC date (`YYYY-MM-DD`). A missing `said_by` SHALL default to the project's git `user.name`, else `user`.

#### Scenario: Full input
- **WHEN** the command gets text, why `lockfile is pnpm`, said_by `Ana`, said_at `2026-12-01` and paths `["web/**"]`
- **THEN** the saved rule reads back with exactly those values and `enforce: remind`

#### Scenario: Defaults filled
- **WHEN** the command gets only text and why, in a git repo whose `user.name` is `Ana`
- **THEN** the saved rule has `said_by: Ana` and `said_at` equal to today's UTC date

#### Scenario: No git name
- **WHEN** the command gets only text and why, outside a git repo
- **THEN** the saved rule has `said_by: user`

#### Scenario: Task rule
- **WHEN** the command gets text, why and `match: prompt: migration`
- **THEN** the rule is saved in `.claude/dolph/rules/` with that match

#### Scenario: Replace and distinct fields
- **WHEN** the command gets two `replaces:` lines and `distinct: yes`
- **THEN** both ids are read and neither line is refused as a repeated field

### Requirement: Save command output
On success the save command SHALL print the saved rule's id and its path relative to the project, followed by `; retired <ids>` when it replaced rules, and exit 0. On invalid input (a line that is not `field: value`, a repeated field other than `paths` or `replaces`, text over the length cap, a `distinct` other than `yes`, a `replaces` that is unknown or equals `id`, related rules without `distinct: yes`, empty text, missing `why`, an invalid `match`, an invalid checkable `until`, or both `paths` and `match`) or a refused write it SHALL print the reason to stderr, write nothing, and exit non-zero.

#### Scenario: Missing why
- **WHEN** the command gets text but no `why`
- **THEN** it exits non-zero, says `why` is required, and no rule file is created

#### Scenario: Success output
- **WHEN** a rule with derived id `use-pnpm-not-npm` is saved
- **THEN** stdout contains `use-pnpm-not-npm` and `.claude/rules/dolph/use-pnpm-not-npm.md`

#### Scenario: Paths and match together
- **WHEN** the command gets both `paths` and `match`
- **THEN** it exits non-zero, says to choose one, and no rule file is created

#### Scenario: Bad until date
- **WHEN** the command gets `until: date: 2026-13-45`
- **THEN** it exits non-zero, names the `until` formats, and no rule file is created

#### Scenario: Replaced rules named
- **WHEN** a save replaces rule `use-npm`
- **THEN** stdout names the saved rule, its path and `retired use-npm`

## ADDED Requirements

### Requirement: Skill explains judging related rules
The remember skill SHALL tell Claude to check the rules in its context for one on the same topic before saving, even with no shared words. When the save lists related rules, Claude SHALL judge each one: same rule (`id`), duplicate or contradiction (`replaces`), or about something else (`distinct: yes`). A contradiction with what the user said before SHALL be confirmed with the user first, unless the user's message itself shows they are changing it ("from now on", "instead", "not yarn any more"). A new instruction that never mentions the old choice is not enough.

#### Scenario: Refused as a contradiction
- **WHEN** rule `use-npm` exists, the user says "from now on use pnpm, not npm", and the save lists `use-npm`
- **THEN** Claude saves again with `replaces: use-npm`, and only the pnpm rule is active

#### Scenario: Related but different
- **WHEN** the save lists `api-auth-header` for a new rule about the error format in `src/api`
- **THEN** Claude saves again with `distinct: yes` and both rules are active

#### Scenario: Contradiction with no shared word
- **WHEN** rule `use-yarn` is in Claude's context and the user says "install with pnpm only"
- **THEN** Claude asks the user whether this replaces `use-yarn`, and does not save two active rules that conflict
