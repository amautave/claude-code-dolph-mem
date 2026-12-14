# Spec Delta

## ADDED Requirements

### Requirement: Skill explains lessons
The remember skill SHALL tell Claude how to save a lesson from a failure: one imperative sentence on what works in this project, a `why` naming the command that failed, its error and what worked, `said_by: learned`, a `bash:` match on the failing command when the lesson is about a command, and an update by id when an existing rule already covers it. It SHALL tell Claude not to save typos or one-off slips.

#### Scenario: Lesson after a wrong package manager
- **WHEN** under `./try-plugin` `npm test` fails, `pnpm test` succeeds, and Claude follows the Stop hook's prompt
- **THEN** a new rule in `.claude/dolph/rules/` has a `bash:` match that matches `npm test`, `said_by: learned`, and a `why` naming `npm test` and `pnpm test`

#### Scenario: Typo is not saved
- **WHEN** under `./try-plugin` `npm tset` fails, `npm test` succeeds, and Claude follows the Stop hook's prompt
- **THEN** no new rule is saved
