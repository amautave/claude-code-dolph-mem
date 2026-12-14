# hook-runtime Specification

## Purpose

Defines which Claude Code hook events the plugin listens to and the contract every hook keeps, so later changes add behavior without risking the user's session.

## Requirements

### Requirement: Registered hook events
The plugin SHALL register handlers for SessionStart, UserPromptSubmit, PreToolUse, PostToolUse, PostToolUseFailure, SubagentStart and Stop, each running a Node script shipped in the plugin and located through `${CLAUDE_PLUGIN_ROOT}`.

#### Scenario: Plugin validates
- **WHEN** `claude plugin validate solution` runs
- **THEN** it reports no errors

#### Scenario: Hooks fire under try-plugin
- **WHEN** the plugin is loaded with `./try-plugin` on another project and a session starts, a prompt is sent, a tool runs, a subagent starts and a Bash command fails
- **THEN** each registered handler runs (seen in `claude --debug` output) without an error shown to the user

### Requirement: Hooks fail open
A hook handler SHALL exit 0 and print nothing to stdout when it has nothing to do or when it hits any error, including invalid or empty stdin. It SHALL NOT block, deny or alter the session unless a later change gives it that job.

#### Scenario: Garbage input
- **WHEN** a handler receives non-JSON on stdin
- **THEN** it exits 0 with empty stdout

#### Scenario: Normal input, no behavior yet
- **WHEN** a handler receives a valid hook payload for its event
- **THEN** it exits 0 with empty stdout

### Requirement: No network
Hook handlers and plugin scripts SHALL make no network calls of their own. The only exception is the opt-in model call of `model-assist`, made through the user's Claude Code.

#### Scenario: No network modules
- **WHEN** the plugin's scripts are searched for `http`, `https`, `net`, `dgram` or `fetch(` usage
- **THEN** none is found (enforced by a test)

#### Scenario: Only two programs
- **WHEN** the plugin's scripts are searched for started programs
- **THEN** only `git` and the model call's `claude` are found (enforced by a test)

### Requirement: Stop hook output shape
The Stop handler SHALL print `decision` and `reason` at the top level of its JSON output, not inside `hookSpecificOutput`. Other handlers keep their output inside `hookSpecificOutput`.

#### Scenario: Stop blocks
- **WHEN** the Stop handler blocks
- **THEN** its stdout is JSON with `decision: "block"` and a `reason` string at the top level, and no `hookSpecificOutput`
