# Spec Delta

## MODIFIED Requirements

### Requirement: Registered hook events
The plugin SHALL register handlers for SessionStart, UserPromptSubmit, PreToolUse, PostToolUse, PostToolUseFailure, SubagentStart and Stop, each running a Node script shipped in the plugin and located through `${CLAUDE_PLUGIN_ROOT}`.

#### Scenario: Plugin validates
- **WHEN** `claude plugin validate solution` runs
- **THEN** it reports no errors

#### Scenario: Hooks fire under try-plugin
- **WHEN** the plugin is loaded with `./try-plugin` on another project and a session starts, a prompt is sent, a tool runs, a subagent starts and a Bash command fails
- **THEN** each registered handler runs (seen in `claude --debug` output) without an error shown to the user
