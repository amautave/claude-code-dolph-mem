# rule-enforcement Specification

## Purpose

Stops a saved rule from being broken again: counts each break of a rule, and after the second one blocks the action that breaks it instead of repeating the reminder.

## Requirements

### Requirement: Forbid names the breaking action
A rule's optional `forbid` SHALL name the action that breaks it: `bash: <pattern>` matches a Bash command (regular expression, case-insensitive) and `edit: <glob>` matches the file, relative to the project root, of an `Edit`, `Write`, `MultiEdit` or `NotebookEdit` call. `Read` and other tools SHALL never match `forbid`.

#### Scenario: Bash forbid
- **WHEN** rule `pnpm-tests` has `forbid: "bash: \\bnpm (test|run test)\\b"` and Claude runs `cd web && npm test`
- **THEN** the call matches the rule's `forbid`

#### Scenario: Edit forbid
- **WHEN** rule `gen-is-generated` has `forbid: "edit: src/gen/**"` and Claude writes `src/gen/api.ts`
- **THEN** the call matches the rule's `forbid`

#### Scenario: Read never matches
- **WHEN** Claude reads `src/gen/api.ts`
- **THEN** the call does not match `gen-is-generated`'s `forbid`

### Requirement: A forbid match on an unseen rule is held once
When a call matches the `forbid` of a `remind` rule not yet shown in this context, the PreToolUse hook SHALL deny it once with the rule's id, text and why, as scoped recall holds a call, and SHALL NOT count a break.

#### Scenario: First attempt in a session
- **WHEN** rule `pnpm-tests` (no `match`, folder scope `web/**`) was not shown in this context and Claude runs `npm test`
- **THEN** the call is denied with the rule's text and the rule's break count is unchanged

### Requirement: A forbid match on a shown rule counts a break
When a call matches the `forbid` of a `remind` rule already shown in this context, the PreToolUse hook SHALL count one break for that rule. A project-wide rule (no `paths`, no `match`) SHALL count as shown from session start. Without a session id the hook SHALL NOT count a break.

#### Scenario: Retry after the hold
- **WHEN** `pnpm-tests` was held once in this context and Claude runs `npm test` again
- **THEN** the rule's break count goes from 0 to 1

#### Scenario: Project-wide rule broken at once
- **WHEN** project-wide rule `no-force-push` has `forbid: "bash: git push .*--force"` and Claude runs `git push --force` for the first time in a session
- **THEN** the call is not held as unseen and the rule's break count goes up by 1

#### Scenario: No session id
- **WHEN** a PreToolUse payload has no `session_id` and the command matches a `remind` rule's `forbid`
- **THEN** no break is counted

### Requirement: First break warns
When a counted break leaves a rule below 2 breaks, the hook SHALL let the call run and SHALL add context naming the rule's id and text, the count (`1 of 2`) and that the next break blocks it.

#### Scenario: Break one
- **WHEN** `pnpm-tests` has 0 breaks and Claude breaks it after it was shown
- **THEN** the call is not denied and the context says break 1 of 2 and that the next one is blocked

### Requirement: Second break blocks
When a rule reaches 2 breaks, the plugin SHALL save the rule with `enforce: block` through the redacting write path, keeping every other field, and the hook SHALL deny the call that broke it.

#### Scenario: Break two
- **WHEN** `pnpm-tests` has 1 break and Claude breaks it again, in this session or a later one
- **THEN** the call is denied and the rule file now holds `enforce: "block"` with its text, why and scope unchanged

#### Scenario: Escalation write refused
- **WHEN** the rule file cannot be written during escalation
- **THEN** the hook exits 0, the count is kept, and the call is not denied

### Requirement: Blocked rules deny every match
A call matching the `forbid` of a rule with `enforce: block` SHALL be denied in every session and context, shown or not, with or without a session id. The reason SHALL hold the rule's id, text and why, say the action is blocked because the rule was broken repeatedly, tell Claude to do it another way or ask the user, and say only the user can lift the block.

#### Scenario: Later session
- **WHEN** `pnpm-tests` is blocked and a new session runs `npm test`
- **THEN** the call is denied with the rule's text and the word `blocked`

#### Scenario: Retry stays blocked
- **WHEN** Claude runs the same command again after the denial
- **THEN** it is denied again

#### Scenario: Other commands pass
- **WHEN** `pnpm-tests` is blocked and Claude runs `pnpm test`
- **THEN** the rule gives no decision

### Requirement: Reported breaks
The `break` command SHALL take `id: <rule id>` on stdin, count one break for that active rule, and print the new count. On the second break it SHALL escalate a rule that has a `forbid` and print that it is now blocked. For a rule without `forbid` it SHALL print that the rule cannot block until the user names the action that breaks it, to be saved as `forbid`. An unknown id SHALL fail, change nothing and exit non-zero.

#### Scenario: Reported once
- **WHEN** the user says Claude broke `pnpm-tests` and Claude runs the `break` command with `id: pnpm-tests`
- **THEN** the count is 1 and the output says `1 of 2`

#### Scenario: Reported twice with forbid
- **WHEN** `pnpm-tests` has 1 break and the command runs again for it
- **THEN** the rule is saved with `enforce: block` and the output says it is blocked

#### Scenario: No forbid
- **WHEN** rule `small-commits` has no `forbid`, 1 break, and the command runs for it
- **THEN** the count is 2, the rule stays `remind`, and the output asks for a `forbid`

#### Scenario: Unknown id
- **WHEN** the command runs with `id: nope`
- **THEN** it exits non-zero and `.dolph/state.json` is unchanged

### Requirement: Lifting a block
Saving a rule again by `id` with `enforce: remind` SHALL reset its break count to 0. Saving it by `id` without `enforce` SHALL keep its current `enforce`. The plugin SHALL NOT lower `enforce` on its own.

#### Scenario: User lifts the block
- **WHEN** the user asks to allow `npm test` again and Claude saves `pnpm-tests` by id with `enforce: remind`
- **THEN** the rule is `remind`, its count is 0, and the next `npm test` in a context that saw the rule counts break 1

#### Scenario: Rewording keeps the block
- **WHEN** `pnpm-tests` is blocked and Claude saves it by id with a new `why` and no `enforce`
- **THEN** the rule is still `enforce: block`

### Requirement: Break state is local and holds no text
Break counts SHALL be kept in `.dolph/state.json` through the redacting write path, as rule id, count and the UTC date of the last break, and SHALL NOT hold prompt, command or file text. Counts of rules that are no longer active SHALL be ignored.

#### Scenario: Stored shape
- **WHEN** a break is counted for a command holding `ghp_` followed by 36 letters
- **THEN** `.dolph/state.json` holds only `pnpm-tests`, the count and a date for it, and not the command

### Requirement: Escalation works across sessions under ./try-plugin
Breaking a rule twice SHALL block its action in the next session. This SHALL be checked under `./try-plugin` on a separate git project.

#### Scenario: Remind, then block
- **WHEN** under `./try-plugin` a rule with a `forbid` is broken once in one session and once in the next
- **THEN** the second break is denied, the rule file holds `enforce: "block"`, and a third session's matching call is denied before it runs
