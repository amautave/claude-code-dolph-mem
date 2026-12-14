# Spec Delta

## MODIFIED Requirements

### Requirement: Recall state is local and bounded
Shown-rule tracking SHALL be kept in `.dolph/state.json` through the redacting write path, SHALL hold only session ids, agent ids, agent types, tool call ids and rule keys (never prompt, command or file text), and SHALL keep at most 20 sessions, their subagents' entries included, dropping the oldest. If the state cannot be written, the hook SHALL NOT deny the call.

#### Scenario: Old sessions dropped
- **WHEN** rules are shown in a 21st session
- **THEN** state holds tracking for the 20 most recent sessions only

#### Scenario: State write refused
- **WHEN** writing `.dolph/state.json` fails during a hold
- **THEN** the hook exits 0 and does not deny the call

## ADDED Requirements

### Requirement: Task rules reach subagents
When Claude starts a subagent with a task that matches a rule's `prompt:` pattern, that subagent SHALL get the rule's id, text and why before its first step. A subagent whose task matches no rule SHALL get none. Starting the subagent SHALL NOT be denied, rewritten or auto-approved for this.

#### Scenario: Delegated migration
- **WHEN** rule `down-step` has `match: "prompt: migrat"` and Claude starts a subagent with the task `write the migration for orders`
- **THEN** the subagent's context holds the rule's text

#### Scenario: Launch that failed
- **WHEN** an `Agent` call with a matching task fails or is reported as denied, and a later subagent of the same type starts with an unrelated task
- **THEN** the later subagent gets no task rule

#### Scenario: Unrelated task
- **WHEN** Claude starts a subagent with the task `rename a button`
- **THEN** no task rule is added to it
