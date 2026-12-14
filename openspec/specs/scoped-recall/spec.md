# scoped-recall Specification

## Purpose

Decides when a saved rule reaches Claude: on a matching prompt, file or command, once per context (main conversation and each subagent), and again after the context is compacted or cleared, so rules apply where they belong and nowhere else.

## Requirements

### Requirement: Task rules on matching prompts
When a user prompt matches a rule's `prompt:` pattern (case-insensitive), the UserPromptSubmit hook SHALL add that rule's id, text and why to Claude's context. A rule that does not match SHALL NOT be shown.

#### Scenario: Matching prompt
- **WHEN** rule `migrations-reversible` has `match: "prompt: migration"` and the prompt is `add a migration for the orders table`
- **THEN** the hook output's context holds the rule's text and why

#### Scenario: Unrelated prompt
- **WHEN** the same rule exists and the prompt is `fix the navbar colour`
- **THEN** the hook output does not hold the rule

### Requirement: Project-wide rules added mid-session
The UserPromptSubmit hook SHALL add to context every project-wide rule (no `paths`, no `match`) that was added or whose text changed since the session started or was last compacted or cleared.

#### Scenario: Rule saved in this session
- **WHEN** a project-wide rule is saved during a session and the user sends another prompt
- **THEN** that prompt's hook output holds the new rule's text

#### Scenario: Rule present at session start
- **WHEN** a project-wide rule existed when the session started
- **THEN** no prompt hook in that session repeats it

### Requirement: Folder rules on file reads
When Claude reads a file whose path, relative to the project root, matches a glob in a rule's `paths`, the PreToolUse hook SHALL add that rule to context and SHALL let the read proceed.

#### Scenario: Read in scope
- **WHEN** rule `legacy-frozen` has `paths: ["src/legacy/**"]` and Claude reads `src/legacy/cart.js`
- **THEN** the hook output adds the rule to context and does not deny the call

#### Scenario: Read out of scope
- **WHEN** Claude reads `src/new/cart.js`
- **THEN** the hook output does not hold `legacy-frozen`

### Requirement: Hold once before acting
Before an `Edit`, `Write`, `MultiEdit` or `NotebookEdit` of a file matching a rule's `paths`, or a Bash command matching a rule's `bash:` pattern, the PreToolUse hook SHALL deny the call once, with a reason that holds the matching rules' ids, text and why and says to follow them and retry. It SHALL NOT hold for a rule already shown in this session.

#### Scenario: First edit in scope
- **WHEN** `legacy-frozen` has not been shown in the session and Claude edits `src/legacy/cart.js`
- **THEN** the call is denied and the reason holds the rule's text

#### Scenario: Retry passes
- **WHEN** Claude makes the same edit again in the same session
- **THEN** the hook gives no decision for `legacy-frozen`

#### Scenario: Read first, then edit
- **WHEN** Claude read `src/legacy/cart.js` earlier in the session and now edits it
- **THEN** the edit is not held

#### Scenario: Moment rule on a command
- **WHEN** rule `test-before-push` has `match: "bash: git push"` and Claude runs `git push origin main` for the first time in the session
- **THEN** the call is denied with the rule's text in the reason

### Requirement: Once per session
The plugin SHALL show each rule at most once per context (the main conversation, and each subagent), keyed by the hook input's session id, its `agent_id` when present, and the rule's id and text. A rule whose text changed SHALL count as not shown. Without a session id the hook SHALL add matching rules as context and SHALL NOT deny any call.

#### Scenario: Second matching prompt
- **WHEN** a `prompt:` rule was shown on an earlier prompt of the session and a later prompt matches it again
- **THEN** the later hook output does not repeat it

#### Scenario: Subagent gets the rule too
- **WHEN** a `bash:` rule was already shown to the main conversation and a subagent of that session runs a matching command for the first time
- **THEN** the subagent's call is denied with the rule's text in the reason

#### Scenario: Subagent does not use up the main conversation's showing
- **WHEN** a folder rule was shown only to a subagent and the main conversation then edits a file in its scope
- **THEN** the main conversation's edit is held with the rule's text

#### Scenario: No session id
- **WHEN** a PreToolUse payload has no `session_id` and the edited file matches a folder rule
- **THEN** the hook adds the rule as context and does not deny the call

### Requirement: Shown again after compact or clear
When SessionStart fires with source `compact` or `clear`, the plugin SHALL forget which rules were shown to the main conversation of that session, so matching rules are shown again.

#### Scenario: After compact
- **WHEN** a folder rule was shown, then the session is compacted, then Claude edits a file in its scope
- **THEN** the edit is held once again with the rule's text

### Requirement: Recall state is local and bounded
Shown-rule tracking SHALL be kept in `.dolph/state.json` through the redacting write path, SHALL hold only session ids, agent ids, agent types, tool call ids and rule keys (never prompt, command or file text), and SHALL keep at most 20 sessions, their subagents' entries included, dropping the oldest. If the state cannot be written, the hook SHALL NOT deny the call.

#### Scenario: Old sessions dropped
- **WHEN** rules are shown in a 21st session
- **THEN** state holds tracking for the 20 most recent sessions only

#### Scenario: State write refused
- **WHEN** writing `.dolph/state.json` fails during a hold
- **THEN** the hook exits 0 and does not deny the call

### Requirement: Recall output stays short
A single hook output SHALL show at most 5 rules. Rules beyond that SHALL be named by id with the folder they are in.

#### Scenario: Many matching rules
- **WHEN** 7 folder rules match an edited file
- **THEN** the reason holds 5 rules in full and names the other 2 by id

### Requirement: Rules apply across session boundaries
A saved rule SHALL reach Claude in the session that saved it, after `/compact`, after `/clear`, and in the next session, each when its scope matches. This SHALL be checked under `./try-plugin`.

#### Scenario: Same session
- **WHEN** under `./try-plugin` a folder rule and a `bash:` rule are saved and Claude then works in that scope in the same session
- **THEN** Claude follows each rule, and the transcript shows the rule text in context

#### Scenario: After compact and clear
- **WHEN** the same session runs `/compact`, works in scope, then runs `/clear` and works in scope again
- **THEN** each time Claude has the rule text before acting

#### Scenario: Next session
- **WHEN** a new session starts in the project and works in scope
- **THEN** Claude has the rule text before acting, and project-wide rules are in context from the start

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
