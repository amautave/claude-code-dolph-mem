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

### Requirement: No network
Hook handlers and plugin scripts SHALL make no network calls of their own. The only exception is the opt-in model call of `model-assist`, made through the user's Claude Code.

#### Scenario: No network modules
- **WHEN** the plugin's scripts are searched for `http`, `https`, `net`, `dgram` or `fetch(` usage
- **THEN** none is found (enforced by a test)

#### Scenario: Only two programs
- **WHEN** the plugin's scripts are searched for started programs
- **THEN** only `git` and the model call's `claude` are found (enforced by a test)
