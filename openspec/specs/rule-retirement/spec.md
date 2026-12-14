# rule-retirement Specification

## Purpose

Ends a saved rule when its stated condition is met, and notices when a rule has gone stale because the code it names moved or was deleted, so old orders stop reaching Claude.

## Requirements

### Requirement: Met conditions retire automatically
At SessionStart the plugin SHALL check each rule's checkable `until` (`date:`, `merged:`, `gone:`, `exists:`). It SHALL retire each rule whose condition is met and add to Claude's context the id, text and reason of each rule retired, saying it no longer applies.

#### Scenario: Date passed
- **WHEN** a rule has `until: "date: 2026-12-01"` and today (UTC) is 2026-12-14
- **THEN** after SessionStart the rule is in `.claude/dolph/retired/` and no longer in its rule folder, and the hook output names it as retired

#### Scenario: Date not yet passed
- **WHEN** a rule has `until: "date: 2026-12-14"` and today (UTC) is 2026-12-14
- **THEN** the rule stays where it is

#### Scenario: File gone
- **WHEN** a rule has `until: "gone: src/legacy/**"` and no project file matches `src/legacy/**`
- **THEN** the rule is retired

#### Scenario: File exists
- **WHEN** a rule has `until: "exists: src/checkout-v2/index.js"` and that file exists
- **THEN** the rule is retired

#### Scenario: Nothing met
- **WHEN** no rule has a met condition and none is stale
- **THEN** no rule file changes and the hook output holds no retirement or proposal text

### Requirement: Merged branch check
A `merged: <branch>` condition SHALL be met when the branch, local or `origin/<branch>`, has been merged into the default branch (`origin`'s or the local one) by a merge commit, or a local branch with commits of its own, as its reflog shows, has been fast-forwarded into it. A branch with no commits of its own SHALL NOT count as merged. The check SHALL use only local git data.

#### Scenario: Merged by merge commit
- **WHEN** a rule has `until: "merged: redesign"` and `redesign` was merged into `main` with a merge commit
- **THEN** the rule is retired at SessionStart

#### Scenario: Fast-forwarded
- **WHEN** commits were made on `redesign` and `main` was fast-forwarded to it
- **THEN** the rule is retired at SessionStart

#### Scenario: Merged but not pushed
- **WHEN** `redesign` was merged into the local `main`, which is ahead of `origin/main`
- **THEN** the rule is retired at SessionStart

#### Scenario: Branch just created
- **WHEN** `redesign` points at a commit on `main`'s first-parent history
- **THEN** the rule is not retired

#### Scenario: Branch not found
- **WHEN** neither `redesign` nor `origin/redesign` exists
- **THEN** the rule is not retired and is proposed, saying the branch was not found and may have been merged and deleted

### Requirement: Uncertain checks never retire
When a check cannot be done (no git, a git command fails or times out, the file list is incomplete), the plugin SHALL NOT retire the rule and SHALL NOT report it stale on that ground.

#### Scenario: Not a git repo
- **WHEN** a rule has `until: "merged: redesign"` in a project without git
- **THEN** the rule is not retired

### Requirement: Free-text conditions are proposed
At SessionStart the plugin SHALL list every rule whose `until` is not a checkable kind as a proposal, with its id, text and condition, telling Claude to ask the user whether the condition is met and to retire or keep the rule with the retire skill.

#### Scenario: Free text
- **WHEN** a rule has `until: "the redesign ships"`
- **THEN** the hook output lists it as a proposal with that condition, and the rule file is unchanged

### Requirement: Stale rules are proposed
At SessionStart the plugin SHALL propose a rule as stale when its `paths` globs match no project file, or when a path written in backticks in its text names no existing file or folder. The proposal SHALL name what is missing.

#### Scenario: Folder emptied
- **WHEN** a rule has `paths: ["src/legacy/**"]` and no project file matches
- **THEN** the hook output proposes the rule and names `src/legacy/**`

#### Scenario: Referenced file moved
- **WHEN** a rule's text says ``Keep `src/cart/total.js` pure`` and that file does not exist
- **THEN** the hook output proposes the rule and names `src/cart/total.js`

#### Scenario: Not a path
- **WHEN** a rule's text holds `` `npm test` `` or `` `https://x.dev/a.md` ``
- **THEN** that text is not checked as a path

### Requirement: Proposals stay short
A single SessionStart output SHALL list at most 5 proposals in full and name the rest by id.

#### Scenario: Many proposals
- **WHEN** 7 rules are stale
- **THEN** the output lists 5 in full and names the other 2 by id

### Requirement: Retired rule folder
Retiring SHALL move the rule to `<project>/.claude/dolph/retired/<id>.md`, keep all its fields, and add `retired_at` (UTC date) and `retired_why`. Retired rules SHALL NOT be listed, indexed, shown by recall or checked again.

#### Scenario: Retired file
- **WHEN** rule `legacy-frozen` is retired with reason `gone: src/legacy/**`
- **THEN** `.claude/dolph/retired/legacy-frozen.md` holds its text, why, said_by, said_at, `retired_at` and `retired_why`, and the session-start index does not list it

### Requirement: Retire command
The plugin SHALL ship a retire command that takes `field: value` lines on stdin: `retire: <id>` with a required `why`, or `keep: <id>` with a required `why`. It SHALL print what it did and exit 0, or print the reason to stderr, change nothing, and exit non-zero for an unknown id or bad input.

#### Scenario: Retire by id
- **WHEN** the command gets `retire: legacy-frozen` and `why: the rewrite shipped`
- **THEN** the rule is in `.claude/dolph/retired/` with `retired_why: the rewrite shipped`

#### Scenario: Unknown id
- **WHEN** the command gets `retire: no-such-rule`
- **THEN** it exits non-zero and no file changes

### Requirement: Kept rules are not proposed again
When the user keeps a proposed rule, the plugin SHALL NOT propose it again until its text, `paths` or `until` changes. Kept-rule tracking SHALL be kept in `.dolph/state.json` as rule ids and short hashes only. A checkable `until` that becomes met SHALL still retire a kept rule.

#### Scenario: Kept stale rule
- **WHEN** the user keeps stale rule `legacy-frozen` and a new session starts
- **THEN** the hook output does not propose `legacy-frozen`

#### Scenario: Kept rule changed
- **WHEN** a kept rule's `paths` are changed with the remember skill and it is still stale
- **THEN** the next SessionStart proposes it again

### Requirement: Retire skill
The plugin SHALL ship a `retire` skill, invocable as `/dolph-mem:retire` and by Claude, that tells Claude to retire a rule when the user says its condition is met or it no longer applies, to keep it when the user says so, and to run the retire command.

#### Scenario: User says the condition is met
- **WHEN** under `./try-plugin` a rule has `until: "the redesign ships"` and the user says `the redesign shipped today`
- **THEN** Claude retires the rule and it is in `.claude/dolph/retired/`

#### Scenario: Plugin validates with the skill
- **WHEN** `claude plugin validate solution` runs
- **THEN** it reports no errors

### Requirement: Retirement holds no secret
The retired file and the kept-rule state SHALL be written through the redacting write path.

#### Scenario: Token in retire reason
- **WHEN** the retire command gets a `why` holding a `ghp_` token
- **THEN** the retired file holds `[redacted]` and not the token
