# instruction-hygiene Specification

## Purpose

Keeps the project's rules clean: no duplicate or contradicting rule is added before Claude judges the related rules, replaced rules are retired, and rules stay short enough to load every session.

## Requirements

### Requirement: Related rules are shown for judgment on save
When the save command gets a rule whose text shares a topic word with an active rule, and no `distinct: yes`, it SHALL exit non-zero, write nothing, and list up to 5 such rules, most shared words first, with id and text. Topic words are compared case-insensitively and leave out common words and words under 3 characters. The plugin SHALL NOT decide whether they are duplicates or contradictions.

#### Scenario: Duplicate rule
- **WHEN** rule `use-pnpm-not-npm` says "Use pnpm, not npm." and the command gets `text: Always use pnpm instead of npm.` with no `id`
- **THEN** it exits non-zero, no rule file is created, and the output lists `use-pnpm-not-npm` and its text

#### Scenario: Contradicting rule
- **WHEN** rule `use-pnpm-not-npm` exists and the command gets `text: Use npm, not pnpm.`
- **THEN** it exits non-zero and lists `use-pnpm-not-npm`

#### Scenario: One shared topic word is enough
- **WHEN** rule `api-auth-header` says "Send the auth token in the Authorization header for src/api calls." and the command gets `text: Return errors from src/api as JSON problem details.`
- **THEN** it exits non-zero and lists `api-auth-header`

#### Scenario: Unrelated rule
- **WHEN** rule `use-pnpm-not-npm` exists and the command gets `text: Write commit messages in English.`
- **THEN** the rule is saved as a new file

#### Scenario: Many related rules
- **WHEN** 8 active rules share a topic word with the new text
- **THEN** the output lists the 5 with the most shared words and says how many more there are

#### Scenario: Output asks for a judgment
- **WHEN** a save is refused with related rules
- **THEN** the output asks Claude to judge each listed rule, and to rerun with `id: <id>` if it is the same rule, `replaces: <id>` if the new rule replaces it, or `distinct: yes` if every listed rule is about something else

#### Scenario: New text not echoed
- **WHEN** a save is refused with related rules
- **THEN** the output does not repeat the new rule's text

### Requirement: CLAUDE.md lines are checked too
The save and tidy commands SHALL compare rule text with the lines of the project's `CLAUDE.md`, `.claude/CLAUDE.md` and `CLAUDE.local.md`, leaving out headings, code blocks and comments, and SHALL mask secrets in every line they print. The plugin SHALL NOT write those files; the skills tell Claude to remove or update a repeating or contradicting line with an edit the user approves.

#### Scenario: Contradicting line
- **WHEN** `CLAUDE.md` says "Use npm" and a rule "Use pnpm, never npm" is saved without `distinct`
- **THEN** nothing is saved, the output names the line, and `CLAUDE.md` is unchanged

### Requirement: Update skips the check against itself
When the input carries an `id`, the save command SHALL look for related rules only among the other active rules.

#### Scenario: Restated decision
- **WHEN** the command gets `id: use-pnpm-not-npm` with reworded text and no other rule shares a topic word
- **THEN** the rule is updated and the output lists no related rule

#### Scenario: Update related to a third rule
- **WHEN** the command gets `id: a` with text that shares a topic word with rule `b`
- **THEN** it exits non-zero and lists `b`

### Requirement: Distinct rules can be saved
With `distinct: yes`, the save command SHALL skip the related-rule check and save the rule. Claude sends it only after judging every listed rule.

#### Scenario: Claude judged they differ
- **WHEN** a related rule exists and the command gets the same text with `distinct: yes`
- **THEN** the rule is saved as a new file and the old rule is unchanged

#### Scenario: Distinct with replaces
- **WHEN** rules `a` and `b` are related, and the command gets `replaces: a` and `distinct: yes`
- **THEN** the new rule is saved, `a` is retired and `b` is unchanged

#### Scenario: Other distinct value
- **WHEN** the command gets `distinct: no`
- **THEN** it exits non-zero and no rule file is created

### Requirement: Replace retires the old rules
With one or more `replaces: <id>` lines, the save command SHALL save the new rule, then move each named rule to the retired folder with `retired_why` set to `replaced by <new id>`. The related-rule check SHALL ignore the replaced rules but still apply to the others.

#### Scenario: One rule replaced
- **WHEN** rule `use-npm` exists and the command gets `text: Use pnpm, not npm.` with `replaces: use-npm`
- **THEN** the new rule is saved, `use-npm` is in `.claude/dolph/retired/` with `retired_why: replaced by <new id>`, and it is no longer active

#### Scenario: Two rules merged
- **WHEN** the command gets two `replaces:` lines for rules `a` and `b`
- **THEN** one new rule is saved and both `a` and `b` are retired

#### Scenario: Unknown replaced id
- **WHEN** the command gets `replaces: no-such-rule`
- **THEN** it exits non-zero and no rule file is created or moved

#### Scenario: Replace and id together
- **WHEN** the command gets `id: a` and `replaces: a`
- **THEN** it exits non-zero and nothing changes

#### Scenario: Output names the replaced rules
- **WHEN** a save replaces rules
- **THEN** the output line names the saved rule and each retired id

### Requirement: Rule text length cap
The save command SHALL refuse a rule whose text is longer than 400 characters, write nothing, and say the limit.

#### Scenario: Long rule
- **WHEN** the command gets a 401-character `text`
- **THEN** it exits non-zero, the error names the 400-character limit, and no rule file is created

#### Scenario: Long and related rule
- **WHEN** the command gets a 401-character `text` that shares a topic word with an active rule
- **THEN** it exits non-zero naming the 400-character limit, and lists no related rule

#### Scenario: At the cap
- **WHEN** the command gets a 400-character `text`
- **THEN** the rule is saved

### Requirement: Size nudge at session start
At SessionStart, when the project-wide rules number more than 20 or their texts total more than 4,000 characters, the context SHALL say so with the counts and ask Claude to suggest `/dolph-mem:tidy` to the user. Nothing SHALL be changed.

#### Scenario: Too many project-wide rules
- **WHEN** the project has 21 project-wide rules
- **THEN** the session start context names 21 rules against the limit of 20 and mentions `/dolph-mem:tidy`, and every rule file is unchanged

#### Scenario: Within limits
- **WHEN** the project has 5 short project-wide rules
- **THEN** the session start context has no size nudge

#### Scenario: Scoped rules do not count
- **WHEN** the project has 30 folder-scoped rules and 2 project-wide rules
- **THEN** the session start context has no size nudge

### Requirement: Tidy report
The tidy command SHALL only read. It SHALL print up to 10 pairs of related active rules (the same topic-word filter as on save, most shared words first, ids and texts), rules over the length cap, and the project-wide totals against the limits. With nothing to report it SHALL say the rules are tidy.

#### Scenario: Related pair
- **WHEN** rules `use-npm` and `use-pnpm-not-npm` share a topic word
- **THEN** the report lists them as one pair with their texts, and no file changes

#### Scenario: Many pairs
- **WHEN** 15 pairs of rules are related
- **THEN** the report lists the 10 with the most shared words and says how many more there are

#### Scenario: Long rule written by hand
- **WHEN** a rule file holds 600 characters of text
- **THEN** the report names that rule as over the cap

#### Scenario: Clean project
- **WHEN** no rules are related, long or over the totals
- **THEN** the report says the rules are tidy

### Requirement: Tidy skill
The plugin SHALL ship a `tidy` skill that runs the tidy command, has Claude judge each related pair (duplicate, contradiction or distinct), proposes merges, rewrites or retirements to the user, and applies only the ones the user approves, using the remember and retire skills.

#### Scenario: Distinct pair
- **WHEN** a reported pair is about different things
- **THEN** Claude says so and proposes no change for it

#### Scenario: User approves a merge
- **WHEN** the user runs `/dolph-mem:tidy`, Claude judges two reported rules to be duplicates, and the user approves merging them
- **THEN** Claude saves one rule with `replaces:` for both and both old rules are in the retired folder

#### Scenario: User declines
- **WHEN** the user says to keep both rules
- **THEN** no rule file changes

#### Scenario: Plugin validates with the skill
- **WHEN** `claude plugin validate solution` runs
- **THEN** it reports no errors

### Requirement: Hygiene holds no secret
Every rule written or retired by a replace SHALL go through the redacting write path, and the tidy report and the related-rule output SHALL never be written to a file. The plugin SHALL make no model or network call to find or judge related rules.

#### Scenario: Token in the replacing rule
- **WHEN** the command replaces a rule and its `why` holds `ghp_` followed by 36 letters
- **THEN** the new rule file holds `[redacted]` and not the token
