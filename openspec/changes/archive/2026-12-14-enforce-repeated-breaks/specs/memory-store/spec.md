# Spec Delta

## MODIFIED Requirements

### Requirement: Rule frontmatter
A rule file SHALL start with YAML frontmatter holding an optional native `paths:` list for folder scope and a `dolph:` map with `id`, `said_by`, `said_at`, `why`, and the optional `until`, `match`, `forbid`, `enforce`. `enforce` SHALL be `remind` or `block`, default `remind`.

#### Scenario: Round trip
- **WHEN** the plugin writes a rule with paths, said_by, said_at, why, until, match, forbid and enforce, then reads it back
- **THEN** every field reads back with the same value

#### Scenario: Project-wide rule has no paths
- **WHEN** a rule has no folder scope
- **THEN** its frontmatter has no `paths:` key

## ADDED Requirements

### Requirement: Forbid format
`forbid` SHALL be `bash: <pattern>`, where the pattern is a regular expression that compiles, or `edit: <glob>` with a non-empty glob. `forbid` SHALL be allowed with `paths`, with `match`, or alone, and SHALL NOT change which folder the rule is stored in. `enforce: block` SHALL need a `forbid`. Saving a rule that breaks any of these SHALL fail and write nothing.

#### Scenario: Bad forbid pattern
- **WHEN** a rule is saved with `forbid: "bash: npm (test"`
- **THEN** the save fails and no file changes

#### Scenario: Unknown forbid kind
- **WHEN** a rule is saved with `forbid: "prompt: npm"`
- **THEN** the save fails and no file changes

#### Scenario: Block without forbid
- **WHEN** a rule is saved with `enforce: block` and no `forbid`
- **THEN** the save fails and no file changes

#### Scenario: Forbid with paths
- **WHEN** a rule is saved with `paths: ["web/**"]` and `forbid: "bash: \\bnpm test\\b"`
- **THEN** it is saved in `.claude/rules/dolph/` with both fields

#### Scenario: Forbid is redacted
- **WHEN** a rule is saved with a `forbid` holding a `ghp_` token
- **THEN** the stored `forbid` holds `[redacted]` in its place
