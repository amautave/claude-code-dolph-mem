# memory-store Specification

## Purpose

Defines where the plugin keeps a project's memory, the format of each store, and how the plugin reads and writes it, so every job uses the same files.

## Requirements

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

### Requirement: Rule frontmatter
A rule file SHALL start with YAML frontmatter holding an optional native `paths:` list for folder scope and a `dolph:` map with `id`, `said_by`, `said_at`, `why`, and the optional `until`, `match`, `forbid`, `enforce`. `enforce` SHALL be `remind` or `block`, default `remind`.

#### Scenario: Round trip
- **WHEN** the plugin writes a rule with paths, said_by, said_at, why, until, match, forbid and enforce, then reads it back
- **THEN** every field reads back with the same value

#### Scenario: Project-wide rule has no paths
- **WHEN** a rule has no folder scope
- **THEN** its frontmatter has no `paths:` key

### Requirement: Rule files load natively
Rule files SHALL be valid Claude Code rule files: Claude Code loads them as project rules, honours `paths:`, and the `dolph:` block does not stop the file loading.

#### Scenario: Scoped rule loads only in its folder
- **WHEN** a session with the plugin works on a file matching a rule's `paths:`
- **THEN** Claude has the rule's text in context, and does not have it when working only outside those paths

### Requirement: List and remove rules
The plugin SHALL list all rules in `.claude/rules/dolph/` with their parsed frontmatter, and remove a rule by id. Files it cannot parse SHALL be skipped, not fatal.

#### Scenario: Remove by id
- **WHEN** the plugin removes rule `x`
- **THEN** `.claude/rules/dolph/x.md` no longer exists and other rule files are unchanged

#### Scenario: Broken file is skipped
- **WHEN** `.claude/rules/dolph/` holds a file with malformed frontmatter
- **THEN** listing returns the other rules and does not throw

### Requirement: Plugin-owned CLAUDE.md block
The plugin SHALL keep project-wide lines only between `<!-- dolph:start -->` and `<!-- dolph:end -->` in the project's `CLAUDE.md`. It SHALL replace the block's content as a whole and SHALL NOT change any text outside it.

#### Scenario: Block added to existing CLAUDE.md
- **WHEN** the plugin writes block lines and `CLAUDE.md` has no markers
- **THEN** the block is appended at the end and the earlier content is byte-identical

#### Scenario: Block replaced
- **WHEN** the plugin writes new lines and the markers exist
- **THEN** only the text between the markers changes

#### Scenario: No CLAUDE.md
- **WHEN** the plugin writes block lines and the project has no `CLAUDE.md`
- **THEN** `CLAUDE.md` is created holding only the block

### Requirement: Local state stays out of git
The plugin SHALL keep counters and logs in `<project>/.dolph/state.json`, and SHALL make sure `<project>/.dolph/.gitignore` exists with content `*` whenever it writes into `.dolph/`. A missing or unreadable state file SHALL read as empty state.

#### Scenario: First state write
- **WHEN** the plugin writes state in a project with no `.dolph/`
- **THEN** `.dolph/state.json` and `.dolph/.gitignore` exist, and `git status` in that project does not list `.dolph/`

#### Scenario: Corrupt state
- **WHEN** `.dolph/state.json` is not valid JSON
- **THEN** reading state returns empty state and does not throw

### Requirement: Project root resolution
The plugin SHALL resolve the project root from `CLAUDE_PROJECT_DIR`. Without it, it SHALL take the hook input's `cwd`, else the process working directory, and use the nearest folder at or above it that holds `.git`, not searching the home folder or above. With no such folder it SHALL use that directory itself.

#### Scenario: Env wins
- **WHEN** `CLAUDE_PROJECT_DIR` is set and the hook input has a different `cwd`
- **THEN** memory is read and written under `CLAUDE_PROJECT_DIR`

#### Scenario: Save from a subfolder
- **WHEN** `CLAUDE_PROJECT_DIR` is not set and the save command runs in `web/src` of a git project
- **THEN** the rule is written under the project's git root

#### Scenario: Git repo in the home folder
- **WHEN** the home folder is a git repo and the project below it has no `.git`
- **THEN** memory is not written to the home folder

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

### Requirement: Until format
`until` SHALL be free text or one of the checkable kinds `date: YYYY-MM-DD`, `merged: <branch>`, `gone: <glob>` and `exists: <glob>`. Saving a rule whose `until` starts with a checkable kind but has an invalid value (not a real date, an empty branch or glob) SHALL fail and write nothing.

#### Scenario: Bad date
- **WHEN** a rule is saved with `until: "date: next week"`
- **THEN** the save fails and no file changes

#### Scenario: Free text
- **WHEN** a rule is saved with `until: "the redesign ships"`
- **THEN** the rule is saved with that `until`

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
