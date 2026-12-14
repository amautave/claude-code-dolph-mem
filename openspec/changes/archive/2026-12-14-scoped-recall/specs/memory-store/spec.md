# Spec Delta

## MODIFIED Requirements

### Requirement: One file per rule
The plugin SHALL store each rule as one markdown file at `<project>/.claude/rules/dolph/<id>.md`, where `<id>` is the rule's unique kebab-case id. A rule with `match` SHALL instead be stored at `<project>/.claude/dolph/rules/<id>.md`, a folder Claude Code does not load. An id SHALL be unique across both folders. The body holds the rule text.

#### Scenario: Write a new rule
- **WHEN** the plugin saves a rule with id `no-edit-legacy-checkout`
- **THEN** the file `<project>/.claude/rules/dolph/no-edit-legacy-checkout.md` exists and its body is the rule text

#### Scenario: Id clash
- **WHEN** the plugin saves a new rule whose derived id matches an existing file of a different rule
- **THEN** the new rule gets a distinct id and the existing file is unchanged

#### Scenario: Match rule location
- **WHEN** the plugin saves a rule with `match: "bash: git push"`
- **THEN** the file is in `.claude/dolph/rules/` and not in `.claude/rules/dolph/`

#### Scenario: Id clash across folders
- **WHEN** a new match rule derives id `x` and `.claude/rules/dolph/x.md` exists
- **THEN** the new rule gets a distinct id

#### Scenario: Update moves folder
- **WHEN** rule `x` in `.claude/rules/dolph/` is saved again by id with a `match`
- **THEN** `.claude/dolph/rules/x.md` holds it and `.claude/rules/dolph/x.md` no longer exists

## ADDED Requirements

### Requirement: Match format
`match` SHALL be `prompt: <pattern>` or `bash: <pattern>`, where the pattern is a regular expression tested case-insensitively on the user's prompt or on a Bash command. A rule SHALL NOT have both `paths` and `match`. Saving a rule with an unknown kind, a pattern that does not compile, or both fields SHALL fail and write nothing.

#### Scenario: Bad pattern
- **WHEN** a rule is saved with `match: "bash: git (push"`
- **THEN** the save fails and no file changes

#### Scenario: Both scopes
- **WHEN** a rule is saved with `paths: ["db/**"]` and `match: "prompt: migration"`
- **THEN** the save fails and no file changes

### Requirement: List and remove span both folders
Listing SHALL return the rules of both rule folders, and removing by id SHALL remove the rule from whichever folder holds it.

#### Scenario: Mixed list
- **WHEN** `.claude/rules/dolph/` holds 2 rules and `.claude/dolph/rules/` holds 1
- **THEN** listing returns 3 rules

#### Scenario: Remove a match rule
- **WHEN** the plugin removes rule `test-before-push`, stored in `.claude/dolph/rules/`
- **THEN** that file no longer exists and other rule files are unchanged
