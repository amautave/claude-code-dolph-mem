# Spec Delta

## MODIFIED Requirements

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
