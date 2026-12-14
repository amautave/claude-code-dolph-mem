# Spec Delta

## MODIFIED Requirements

### Requirement: One file per rule
The plugin SHALL store each rule as one markdown file at `<project>/.claude/rules/dolph/<id>.md`, where `<id>` is the rule's unique kebab-case id. A rule with `match` SHALL instead be stored at `<project>/.claude/dolph/rules/<id>.md`, a folder Claude Code does not load. An id SHALL be unique across both folders and `<project>/.claude/dolph/retired/`. The body holds the rule text.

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

#### Scenario: Id clash with a retired rule
- **WHEN** a new rule derives id `x` and `.claude/dolph/retired/x.md` exists
- **THEN** the new rule gets a distinct id and the retired file is unchanged

#### Scenario: Update moves folder
- **WHEN** rule `x` in `.claude/rules/dolph/` is saved again by id with a `match`
- **THEN** `.claude/dolph/rules/x.md` holds it and `.claude/rules/dolph/x.md` no longer exists

## ADDED Requirements

### Requirement: Until format
`until` SHALL be free text or one of the checkable kinds `date: YYYY-MM-DD`, `merged: <branch>`, `gone: <glob>` and `exists: <glob>`. Saving a rule whose `until` starts with a checkable kind but has an invalid value (not a real date, an empty branch or glob) SHALL fail and write nothing.

#### Scenario: Bad date
- **WHEN** a rule is saved with `until: "date: next week"`
- **THEN** the save fails and no file changes

#### Scenario: Free text
- **WHEN** a rule is saved with `until: "the redesign ships"`
- **THEN** the rule is saved with that `until`
