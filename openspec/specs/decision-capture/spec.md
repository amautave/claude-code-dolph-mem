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

### Requirement: Save command output
On success the save command SHALL print the saved rule's id and its path relative to the project, followed by `; retired <ids>` when it replaced rules, and exit 0. On invalid input (a line that is not `field: value`, a repeated field other than `paths` or `replaces`, text over the length cap, a `distinct` other than `yes`, a `replaces` that is unknown or equals `id`, related rules without `distinct: yes`, empty text, missing `why`, an invalid `match`, an invalid checkable `until`, or both `paths` and `match`) or a refused write it SHALL print the reason to stderr, write nothing, and exit non-zero.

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

#### Scenario: Replaced rules named
- **WHEN** a save replaces rule `use-npm`
- **THEN** stdout names the saved rule, its path and `retired use-npm`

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
The remember skill SHALL tell Claude how to save a lesson from a failure: one imperative sentence on what works in this project, a `why` naming the command that failed, its error and what worked, `said_by: learned`, a `bash:` match and a `bash:` forbid on the failing command when the lesson is about a command, and an update by id when an existing rule already covers it. It SHALL tell Claude not to save typos or one-off slips.

#### Scenario: Lesson after a wrong package manager
- **WHEN** under `./try-plugin` `npm test` fails, `pnpm test` succeeds, and Claude follows the Stop hook's prompt
- **THEN** a new rule in `.claude/dolph/rules/` has a `bash:` match and a `bash:` forbid that match `npm test` and not `pnpm test`, `said_by: learned`, and a `why` naming `npm test` and `pnpm test`

#### Scenario: Typo is not saved
- **WHEN** under `./try-plugin` `npm tset` fails, `npm test` succeeds, and Claude follows the Stop hook's prompt
- **THEN** no new rule is saved

### Requirement: Skill explains judging related rules
The remember skill SHALL tell Claude to check the rules in its context for one on the same topic before saving, even with no shared words. When the save lists related rules, Claude SHALL judge each one: same rule (`id`), duplicate or contradiction (`replaces`), or about something else (`distinct: yes`). A contradiction with what the user said before SHALL be confirmed with the user first, unless the user's message itself shows they are changing it ("from now on", "instead", "not yarn any more"). A new instruction that never mentions the old choice is not enough.

#### Scenario: Refused as a contradiction
- **WHEN** rule `use-npm` exists, the user says "from now on use pnpm, not npm", and the save lists `use-npm`
- **THEN** Claude saves again with `replaces: use-npm`, and only the pnpm rule is active

#### Scenario: Related but different
- **WHEN** the save lists `api-auth-header` for a new rule about the error format in `src/api`
- **THEN** Claude saves again with `distinct: yes` and both rules are active

#### Scenario: Contradiction with no shared word
- **WHEN** rule `use-yarn` is in Claude's context and the user says "install with pnpm only"
- **THEN** Claude asks the user whether this replaces `use-yarn`, and does not save two active rules that conflict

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
