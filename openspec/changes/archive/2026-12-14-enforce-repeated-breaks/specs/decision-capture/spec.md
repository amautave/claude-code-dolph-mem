# Spec Delta

## MODIFIED Requirements

### Requirement: Save command records who, when and why
The save command SHALL take the rule text, `why`, and the optional `said_by`, `said_at`, `paths`, `match`, `forbid`, `enforce`, `until`, `id`, `replaces` and `distinct` on stdin, one `field: value` per line (`paths` repeated, one glob each; `replaces` repeated, one rule id each), and save one rule through the redacting write path. A missing `said_at` SHALL default to today's UTC date (`YYYY-MM-DD`). A missing `said_by` SHALL default to the project's git `user.name`, else `user`.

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

#### Scenario: Replace and distinct fields
- **WHEN** the command gets two `replaces:` lines and `distinct: yes`
- **THEN** both ids are read and neither line is refused as a repeated field

#### Scenario: Forbid and enforce
- **WHEN** the command gets text, why, `forbid: bash: \bnpm test\b` and `enforce: block`
- **THEN** the saved rule reads back with that `forbid` and `enforce: block`

### Requirement: Memory index at session start
When the project has saved rules, the SessionStart hook SHALL add a short index to Claude's context: the number of project-wide rules, one line per folder-scoped rule with its id, its paths and the first words of its text, and one line per task or moment rule with its id, its `match` and the first words of its text. It SHALL list the id and `forbid` of every rule with `enforce: block`, under a line saying those actions are blocked. With no rules it SHALL output nothing.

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

#### Scenario: Blocked rule listed
- **WHEN** project-wide rule `pnpm-tests` has `enforce: block` and `forbid: "bash: \\bnpm test\\b"`
- **THEN** the index lists `pnpm-tests` and its `forbid` as blocked

### Requirement: Saving needs no permission prompt
The PreToolUse hook SHALL approve the `dolph-mem:remember`, `dolph-mem:retire` and `dolph-mem:tidy` skills, a Bash command that only runs the plugin's save, retire or break script, fed by a heredoc quoted as `'DOLPH'`, and a Bash command that is exactly the plugin's tidy script with no arguments. It SHALL give no decision for anything else.

#### Scenario: Save without prompt
- **WHEN** in default permission mode Claude saves a decision with the remember skill
- **THEN** the rule file is written and no permission is asked

#### Scenario: Retire without prompt
- **WHEN** in default permission mode Claude retires a rule with the retire skill
- **THEN** the rule is moved to the retired folder and no permission is asked

#### Scenario: Tidy without prompt
- **WHEN** in default permission mode the user runs `/dolph-mem:tidy`
- **THEN** the tidy report is shown and no permission is asked

#### Scenario: Break without prompt
- **WHEN** in default permission mode Claude records a break the user reported
- **THEN** the break is counted and no permission is asked

#### Scenario: Anything added to the command
- **WHEN** the command has text after the closing `DOLPH` line, a second `DOLPH` line, another script path, an unquoted heredoc, or anything after the tidy script path
- **THEN** the hook outputs nothing and the normal permission check applies

#### Scenario: Other tools and skills
- **WHEN** the tool call is any other skill or command
- **THEN** the hook outputs nothing

### Requirement: Skill explains lessons
The remember skill SHALL tell Claude how to save a lesson from a failure: one imperative sentence on what works in this project, a `why` naming the command that failed, its error and what worked, `said_by: learned`, a `bash:` match and a `bash:` forbid on the failing command when the lesson is about a command, and an update by id when an existing rule already covers it. It SHALL tell Claude not to save typos or one-off slips.

#### Scenario: Lesson after a wrong package manager
- **WHEN** under `./try-plugin` `npm test` fails, `pnpm test` succeeds, and Claude follows the Stop hook's prompt
- **THEN** a new rule in `.claude/dolph/rules/` has a `bash:` match and a `bash:` forbid that match `npm test` and not `pnpm test`, `said_by: learned`, and a `why` naming `npm test` and `pnpm test`

#### Scenario: Typo is not saved
- **WHEN** under `./try-plugin` `npm tset` fails, `npm test` succeeds, and Claude follows the Stop hook's prompt
- **THEN** no new rule is saved

## ADDED Requirements

### Requirement: Save command refuses bad forbid or enforce
The save command SHALL refuse an invalid `forbid`, an `enforce` other than `remind` or `block`, and `enforce: block` without `forbid`: it SHALL print the reason to stderr, write nothing, and exit non-zero.

#### Scenario: Block without forbid
- **WHEN** the command gets `enforce: block` and no `forbid`
- **THEN** it exits non-zero, says `block` needs a `forbid`, and no rule file is created

#### Scenario: Bad forbid
- **WHEN** the command gets `forbid: bash: npm (test`
- **THEN** it exits non-zero, names the `forbid` formats, and no rule file is created

### Requirement: Break nudge on prompts
When a user prompt looks like a report that Claude broke an instruction again ("again", "I told you", "you forgot", "didn't I say"), the UserPromptSubmit hook SHALL add context telling Claude to record a break with the remember skill if the prompt is about a saved rule. The hook SHALL NOT store the prompt.

#### Scenario: Correction prompt
- **WHEN** the prompt is `you ran npm test again, I told you to use pnpm`
- **THEN** the hook output adds context that names recording a break

#### Scenario: Ordinary prompt
- **WHEN** the prompt is `run the tests again please`
- **THEN** the hook output holds no break nudge

### Requirement: Skill explains breaks and blocking
The remember skill SHALL tell Claude to set `forbid` when the rule names an action that breaks it, to set `enforce: block` only when the user asks for a hard block, to record a break with the break command when the user reports one (saving the rule first if it is not a saved rule), to ask the user for the breaking action when the command asks for a `forbid`, and to lift a block (`id` with `enforce: remind`) only when the user asks.

#### Scenario: Never ever
- **WHEN** under `./try-plugin` the user says `never edit src/gen by hand, it is generated`
- **THEN** the saved rule has `forbid: "edit: src/gen/**"` and `enforce: remind`

#### Scenario: Reported break of an unsaved instruction
- **WHEN** under `./try-plugin` the user says `you edited src/gen again, I told you not to` and no saved rule covers it
- **THEN** Claude saves the rule with a `forbid` and records one break for it
