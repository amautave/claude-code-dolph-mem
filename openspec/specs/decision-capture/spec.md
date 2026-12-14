# decision-capture Specification

## Purpose

Turns decisions made in a Claude Code session into stored rules that record who said them, when and why, and makes Claude aware of those rules in later sessions.

## Requirements

### Requirement: Remember skill
The plugin SHALL ship a `remember` skill that the user can invoke as `/dolph-mem:remember` and Claude can invoke on its own. It SHALL instruct Claude to write one short imperative rule, the reason, who said it and an optional folder scope, and to save it with the plugin's save command.

#### Scenario: User invokes the skill
- **WHEN** under `./try-plugin` the user runs `/dolph-mem:remember we use pnpm, not npm, because the lockfile is pnpm`
- **THEN** a new file in `.claude/rules/dolph/` holds a rule about using pnpm, with a `why` mentioning the lockfile

#### Scenario: Plugin validates with the skill
- **WHEN** `claude plugin validate solution` runs
- **THEN** it reports no errors

### Requirement: Save command records who, when and why
The save command SHALL take the rule text, `why`, and the optional `said_by`, `said_at`, `paths`, `match`, `until` and `id` on stdin, one `field: value` per line (`paths` repeated, one glob each), and save one rule through the redacting write path. A missing `said_at` SHALL default to today's UTC date (`YYYY-MM-DD`). A missing `said_by` SHALL default to the project's git `user.name`, else `user`.

#### Scenario: Full input
- **WHEN** the command gets text, why `lockfile is pnpm`, said_by `Ana`, said_at `2026-12-01` and paths `["web/**"]`
- **THEN** the saved rule reads back with exactly those values and `enforce: remind`

#### Scenario: Defaults filled
- **WHEN** the command gets only text and why, in a git repo whose `user.name` is `Ana`
- **THEN** the saved rule has `said_by: Ana` and `said_at` equal to today's UTC date

#### Scenario: No git name
- **WHEN** the command gets only text and why, outside a git repo
- **THEN** the saved rule has `said_by: user`

#### Scenario: Task rule
- **WHEN** the command gets text, why and `match: prompt: migration`
- **THEN** the rule is saved in `.claude/dolph/rules/` with that match

### Requirement: Save command output
On success the save command SHALL print the saved rule's id and its path relative to the project, and exit 0. On invalid input (a line that is not `field: value`, a repeated field, empty text, missing `why`, an invalid `match`, an invalid checkable `until`, or both `paths` and `match`) or a refused write it SHALL print the reason to stderr, write nothing, and exit non-zero.

#### Scenario: Missing why
- **WHEN** the command gets text but no `why`
- **THEN** it exits non-zero, says `why` is required, and no rule file is created

#### Scenario: Success output
- **WHEN** a rule with derived id `use-pnpm-not-npm` is saved
- **THEN** stdout contains `use-pnpm-not-npm` and `.claude/rules/dolph/use-pnpm-not-npm.md`

#### Scenario: Paths and match together
- **WHEN** the command gets both `paths` and `match`
- **THEN** it exits non-zero, says to choose one, and no rule file is created

#### Scenario: Bad until date
- **WHEN** the command gets `until: date: 2026-13-45`
- **THEN** it exits non-zero, names the `until` formats, and no rule file is created

### Requirement: Update an existing rule by id
When the input carries the `id` of an existing rule, the save command SHALL replace that rule's file instead of creating a new one.

#### Scenario: Restated decision
- **WHEN** rule `use-pnpm-not-npm` exists and the command gets `id: use-pnpm-not-npm` with a new why
- **THEN** the rule count is unchanged and the file holds the new why

### Requirement: Saved memory holds no secret
Every field the save command stores SHALL pass through the plugin's redaction, as for any other write.

#### Scenario: Token in the decision
- **WHEN** the rule text or why contains a `ghp_` token or a value from the project's `.env`
- **THEN** the stored file and its name hold `[redacted]` and not the value

### Requirement: Decision nudge on prompts
When a user prompt looks like a lasting decision or instruction, the UserPromptSubmit hook SHALL add context telling Claude to save it with the remember skill if it is lasting, and to record why. Otherwise it SHALL output nothing. The hook SHALL NOT store the prompt.

#### Scenario: Decision prompt
- **WHEN** the prompt is `From now on, never edit files under src/legacy`
- **THEN** the hook exits 0 and its output adds context that names the remember skill

#### Scenario: Ordinary prompt
- **WHEN** the prompt is `fix the failing test in cart.spec.ts`
- **THEN** the hook exits 0 with empty stdout

#### Scenario: Explicit remember request
- **WHEN** the prompt starts with `/dolph-mem:remember`
- **THEN** the hook adds no nudge

#### Scenario: Prompt not stored
- **WHEN** the hook handles any prompt
- **THEN** no file in the project changes

### Requirement: Memory index at session start
When the project has saved rules, the SessionStart hook SHALL add a short index to Claude's context: the number of project-wide rules, one line per folder-scoped rule with its id, its paths and the first words of its text, and one line per task or moment rule with its id, its `match` and the first words of its text. With no rules it SHALL output nothing.

#### Scenario: Scoped and project-wide rules
- **WHEN** the project has 2 project-wide rules and 1 rule with `paths: ["src/legacy/**"]`
- **THEN** the index says 2 project-wide rules are loaded, and lists the scoped rule's id and `src/legacy/**`

#### Scenario: Task and moment rules
- **WHEN** the project has a rule with `match: "bash: git push"`
- **THEN** the index lists its id and `bash: git push`

#### Scenario: No rules
- **WHEN** `.claude/rules/dolph/` is missing or empty
- **THEN** the hook exits 0 with empty stdout

#### Scenario: Index stays short
- **WHEN** the project has more scoped rules than the index limit
- **THEN** the index lists up to the limit and says how many more exist

### Requirement: Saving needs no permission prompt
The PreToolUse hook SHALL approve the `dolph-mem:remember` and `dolph-mem:retire` skills, and a Bash command that only runs the plugin's save script or retire script, fed by a heredoc quoted as `'DOLPH'`. It SHALL give no decision for anything else.

#### Scenario: Save without prompt
- **WHEN** in default permission mode Claude saves a decision with the remember skill
- **THEN** the rule file is written and no permission is asked

#### Scenario: Retire without prompt
- **WHEN** in default permission mode Claude retires a rule with the retire skill
- **THEN** the rule is moved to the retired folder and no permission is asked

#### Scenario: Anything added to the command
- **WHEN** the command has text after the closing `DOLPH` line, a second `DOLPH` line, another script path, or an unquoted heredoc
- **THEN** the hook outputs nothing and the normal permission check applies

#### Scenario: Other tools and skills
- **WHEN** the tool call is any other skill or command
- **THEN** the hook outputs nothing

### Requirement: Saving leaves no temporary file
The remember skill SHALL pass the decision to the save command on stdin and SHALL tell Claude never to write it to a file first.

#### Scenario: No side file
- **WHEN** Claude saves a decision
- **THEN** the only file written is the rule file

### Requirement: Skill explains scope
The remember skill SHALL tell Claude to set `paths` for a folder decision, `match: prompt: …` for a task decision, `match: bash: …` for a decision about a command, and neither for a project-wide decision.

#### Scenario: Moment decision
- **WHEN** under `./try-plugin` the user says `before any git push, run npm test`
- **THEN** the saved rule has a `bash:` match on `git push` and is in `.claude/dolph/rules/`

### Requirement: Skill explains until
The remember skill SHALL tell Claude to set `until` only when the user names an end to the rule, to use a checkable kind (`date:`, `merged:`, `gone:`, `exists:`) when the end can be checked that way, and free text otherwise.

#### Scenario: Until a branch merges
- **WHEN** under `./try-plugin` the user says `don't touch src/checkout until the redesign branch is merged`
- **THEN** the saved rule has `until: "merged: redesign"` or the branch name the user gave

### Requirement: Skill explains lessons
The remember skill SHALL tell Claude how to save a lesson from a failure: one imperative sentence on what works in this project, a `why` naming the command that failed, its error and what worked, `said_by: learned`, a `bash:` match on the failing command when the lesson is about a command, and an update by id when an existing rule already covers it. It SHALL tell Claude not to save typos or one-off slips.

#### Scenario: Lesson after a wrong package manager
- **WHEN** under `./try-plugin` `npm test` fails, `pnpm test` succeeds, and Claude follows the Stop hook's prompt
- **THEN** a new rule in `.claude/dolph/rules/` has a `bash:` match that matches `npm test`, `said_by: learned`, and a `why` naming `npm test` and `pnpm test`

#### Scenario: Typo is not saved
- **WHEN** under `./try-plugin` `npm tset` fails, `npm test` succeeds, and Claude follows the Stop hook's prompt
- **THEN** no new rule is saved
