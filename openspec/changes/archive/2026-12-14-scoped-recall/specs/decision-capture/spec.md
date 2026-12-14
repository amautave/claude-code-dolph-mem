# Spec Delta

## MODIFIED Requirements

### Requirement: Save command records who, when and why
The save command SHALL take the rule text, `why`, and the optional `said_by`, `said_at`, `paths`, `match`, `until` and `id` on stdin, one `field: value` per line (`paths` repeated, one glob each), and save one rule through the redacting write path. A missing `said_at` SHALL default to today's UTC date (`YYYY-MM-DD`). A missing `said_by` SHALL default to the project's git `user.name`, else `user`.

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

### Requirement: Save command output
On success the save command SHALL print the saved rule's id and its path relative to the project, and exit 0. On invalid input (a line that is not `field: value`, a repeated field, empty text, missing `why`, an invalid `match`, or both `paths` and `match`) or a refused write it SHALL print the reason to stderr, write nothing, and exit non-zero.

#### Scenario: Missing why
- **WHEN** the command gets text but no `why`
- **THEN** it exits non-zero, says `why` is required, and no rule file is created

#### Scenario: Success output
- **WHEN** a rule with derived id `use-pnpm-not-npm` is saved
- **THEN** stdout contains `use-pnpm-not-npm` and `.claude/rules/dolph/use-pnpm-not-npm.md`

#### Scenario: Paths and match together
- **WHEN** the command gets both `paths` and `match`
- **THEN** it exits non-zero, says to choose one, and no rule file is created

### Requirement: Memory index at session start
When the project has saved rules, the SessionStart hook SHALL add a short index to Claude's context: the number of project-wide rules, one line per folder-scoped rule with its id, its paths and the first words of its text, and one line per task or moment rule with its id, its `match` and the first words of its text. With no rules it SHALL output nothing.

#### Scenario: Scoped and project-wide rules
- **WHEN** the project has 2 project-wide rules and 1 rule with `paths: ["src/legacy/**"]`
- **THEN** the index says 2 project-wide rules are loaded, and lists the scoped rule's id and `src/legacy/**`

#### Scenario: Task and moment rules
- **WHEN** the project has a rule with `match: "bash: git push"`
- **THEN** the index lists its id and `bash: git push`

#### Scenario: No rules
- **WHEN** `.claude/rules/dolph/` is missing or empty
- **THEN** the hook exits 0 with empty stdout

#### Scenario: Index stays short
- **WHEN** the project has more scoped rules than the index limit
- **THEN** the index lists up to the limit and says how many more exist

## ADDED Requirements

### Requirement: Skill explains scope
The remember skill SHALL tell Claude to set `paths` for a folder decision, `match: prompt: …` for a task decision, `match: bash: …` for a decision about a command, and neither for a project-wide decision.

#### Scenario: Moment decision
- **WHEN** under `./try-plugin` the user says `before any git push, run npm test`
- **THEN** the saved rule has a `bash:` match on `git push` and is in `.claude/dolph/rules/`
