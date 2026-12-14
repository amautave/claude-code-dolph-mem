# Spec Delta

## MODIFIED Requirements

### Requirement: Writes confined to memory locations
The write path SHALL refuse any target outside `<project>/.claude/rules/dolph/`, `<project>/.claude/dolph/rules/`, `<project>/.claude/dolph/retired/`, `<project>/.dolph/` and `<project>/CLAUDE.md`, including targets reached through `..` or symlinks.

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
