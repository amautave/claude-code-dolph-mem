# Tasks

## 1. Save command

- [x] 1.1 Write `solution/scripts/remember.js` (`field: value` lines on stdin; validate text/why/paths; default `said_at` to UTC date and `said_by` to git `user.name` else `user`; save via `rules.save`; print `saved <id> <rel path>`; stderr + exit 1 on any error); verify with `solution/tests/remember.test.js` covering full round trip, defaults with and without a git repo, missing why, bad line, repeated field, update by id, and a `ghp_` token and `.env` value redacted in file content and name
- [x] 1.2 Run `node --test solution/tests/*.test.js`; verify `guards.test.js` still passes with the new script (no write call outside `lib/write.js`, no network module)

## 2. Remember skill

- [x] 2.1 Write `solution/skills/remember/SKILL.md` (name, trigger-rich description, no `allowed-tools`, the seven steps from design.md, the run command using the skill's base directory and a heredoc); verify `claude plugin validate solution` reports no errors

## 3. Hooks

- [x] 3.1 Write `solution/scripts/lib/capture.js` with `looksLikeDecision(prompt)` and `indexText(rules)` (20-rule limit, 80-char cut, project-wide count); verify with `solution/tests/capture.test.js` for decision prompts, ordinary prompts, slash prompts, mixed rules, no rules and over-limit
- [x] 3.2 Wire `UserPromptSubmit` and `SessionStart` in `solution/scripts/hook.js` (handlers return context text; `hook.js` prints the `hookSpecificOutput` JSON); extend `solution/tests/hook.test.js` with a decision prompt (context names the skill), an ordinary prompt (empty stdout), SessionStart on a temp project with rules (index) and without (empty), and a check that no project file changes; verify all tests pass, including the existing garbage-input cases
- [x] 3.3 Write `solution/scripts/lib/approve.js` and wire `PreToolUse` to approve only the remember skill and its exact save command; verify with `solution/tests/approve.test.js` (approved forms; chained commands, second `DOLPH` line, unquoted heredoc, other paths and skills refused) and a hook test
- [x] 3.4 Make `lib/project.js` fall back to the nearest git root (not the home folder or above) when `CLAUDE_PROJECT_DIR` is unset; verify with `tests/project.test.js` (subfolder, nested repo, home repo)

## 4. Integration

- [x] 4.1 Run `./try-plugin` on a separate git project: send `From now on, use pnpm instead of npm because the lockfile is pnpm`; verify Claude saves a rule (file in `.claude/rules/dolph/` with said_by, said_at, why) without a permission stop; then run `/dolph-mem:remember` with a folder-scoped decision and verify the file has `paths:`
- [x] 4.2 In the same project start a new session; verify the index appears in context (ask Claude what dolph-mem rules exist) and lists the scoped rule; record any surprise (e.g. how the skill found the script) in design.md
- [x] 4.3 Run `node --test solution/tests/*.test.js` and `./check`; verify all tests pass and `./check` shows no FAIL except the README one expected until change 9

## Workflow follow-up

- Archive the change after review.
