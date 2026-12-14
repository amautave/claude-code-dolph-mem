# Spec Delta

## MODIFIED Requirements

### Requirement: Save command output
On success the save command SHALL print the saved rule's id and its path relative to the project, and exit 0. On invalid input (a line that is not `field: value`, a repeated field, empty text, missing `why`, an invalid `match`, an invalid checkable `until`, or both `paths` and `match`) or a refused write it SHALL print the reason to stderr, write nothing, and exit non-zero.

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

### Requirement: Saving needs no permission prompt
The PreToolUse hook SHALL approve the `dolph-mem:remember` and `dolph-mem:retire` skills, and a Bash command that only runs the plugin's save script or retire script, fed by a heredoc quoted as `'DOLPH'`. It SHALL give no decision for anything else.

#### Scenario: Save without prompt
- **WHEN** in default permission mode Claude saves a decision with the remember skill
- **THEN** the rule file is written and no permission is asked

#### Scenario: Retire without prompt
- **WHEN** in default permission mode Claude retires a rule with the retire skill
- **THEN** the rule is moved to the retired folder and no permission is asked

#### Scenario: Anything added to the command
- **WHEN** the command has text after the closing `DOLPH` line, a second `DOLPH` line, another script path, or an unquoted heredoc
- **THEN** the hook outputs nothing and the normal permission check applies

#### Scenario: Other tools and skills
- **WHEN** the tool call is any other skill or command
- **THEN** the hook outputs nothing

## ADDED Requirements

### Requirement: Skill explains until
The remember skill SHALL tell Claude to set `until` only when the user names an end to the rule, to use a checkable kind (`date:`, `merged:`, `gone:`, `exists:`) when the end can be checked that way, and free text otherwise.

#### Scenario: Until a branch merges
- **WHEN** under `./try-plugin` the user says `don't touch src/checkout until the redesign branch is merged`
- **THEN** the saved rule has `until: "merged: redesign"` or the branch name the user gave
