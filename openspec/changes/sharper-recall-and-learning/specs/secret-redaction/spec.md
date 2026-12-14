# Spec Delta

## MODIFIED Requirements

### Requirement: Single write path
Every file the plugin persists (rule files and `.dolph/` files) SHALL be written through one write function that redacts the content before it reaches disk.

#### Scenario: No other writer
- **WHEN** the plugin's scripts are searched for file-writing calls
- **THEN** the only call site that writes files is the single write function (enforced by a test)

#### Scenario: Secret in a rule's name
- **WHEN** a new rule's text starts with a secret
- **THEN** neither the file content nor the file name holds it

### Requirement: User text is left as written
The plugin SHALL NOT write to the project's `CLAUDE.md`.

#### Scenario: User line that looks secret
- **WHEN** `CLAUDE.md` holds a user line with a secret-named assignment and a session starts and ends
- **THEN** the file is byte-identical

### Requirement: Writes confined to memory locations
The write path SHALL refuse any target outside `<project>/.claude/rules/dolph/`, `<project>/.claude/dolph/rules/`, `<project>/.claude/dolph/retired/` and `<project>/.dolph/`, including targets reached through `..` or symlinks.

#### Scenario: Path escape refused
- **WHEN** a write targets `<project>/.claude/rules/dolph/../../settings.json`
- **THEN** the write fails and no file changes

#### Scenario: Match rule folder allowed
- **WHEN** a write targets `<project>/.claude/dolph/rules/test-before-push.md`
- **THEN** the file is written, redacted

#### Scenario: Retired folder allowed
- **WHEN** a write targets `<project>/.claude/dolph/retired/legacy-frozen.md`
- **THEN** the file is written, redacted

#### Scenario: Rest of .claude/dolph refused
- **WHEN** a write targets `<project>/.claude/dolph/other.md`
- **THEN** the write fails and no file changes

#### Scenario: CLAUDE.md refused
- **WHEN** a write targets `<project>/CLAUDE.md`
- **THEN** the write fails and the file is unchanged

### Requirement: Stored files are swept
At session start and at the end of each turn, the plugin SHALL re-redact every file it owns: rule files in its rule folders, retired rules and its state file. A file SHALL be rewritten only if redaction changes it, and only through the redacting write path.

#### Scenario: Secret written around the write path
- **WHEN** a rule file in `.claude/rules/dolph/` holds a `ghp_` token that was put there by a Bash command
- **THEN** at the next turn end the file holds `[redacted]` and not the token, and its other content is unchanged

#### Scenario: .env value added later
- **WHEN** a rule saved yesterday mentions `correcthorse` and today `.env` gains `DB_PASS=correcthorse`
- **THEN** at the next session start the rule file holds `[redacted]` instead

#### Scenario: Clean files untouched
- **WHEN** the sweep runs and no owned file holds a secret
- **THEN** no file is rewritten and every modification time is unchanged

#### Scenario: Claude is told
- **WHEN** the session start sweep cleans 2 files
- **THEN** the session start context says that 2 stored files were cleaned of secrets, without quoting any secret

#### Scenario: Sweep cannot read .env
- **WHEN** a `.env` file exists but cannot be read
- **THEN** the sweep changes no file and the hook still exits without error
