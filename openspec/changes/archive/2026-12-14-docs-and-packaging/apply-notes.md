# Apply notes

## 1.1 Facts the README states

| Fact | From |
|---|---|
| Hooks: SessionStart, UserPromptSubmit, PreToolUse, PostToolUse, PostToolUseFailure, Stop; each `node scripts/hook.js <event>`, 10 s timeout | `solution/hooks/hooks.json` |
| Hooks fail open: exit 0, no output, on any error | `scripts/hook.js` |
| Watched tools: Read, Edit, Write, MultiEdit, NotebookEdit, Bash; failures logged for Bash only | `scripts/hook.js` |
| First scoped-rule hit on a change or command holds the call once; Read only adds context | `scripts/hook.js` |
| Skills `remember`, `retire`, `tidy`; commands `remember.js`, `break.js`, `retire.js`, `tidy.js` | `skills/*/SKILL.md`, `scripts/` |
| Plugin approves its own three skills and commands without a permission prompt | `scripts/lib/approve.js` |
| Paths written: `.claude/rules/dolph/`, `.claude/dolph/rules/`, `.claude/dolph/retired/`, `.dolph/state.json`, `.dolph/.gitignore` (`*`) | `scripts/lib/rules.js`, `state.js`, `write.js` |
| `CLAUDE.md`: only an existing `dolph` block is rewritten, by the secret sweep. No command creates one (`writeBlock` has no other caller). design.md said otherwise; README follows the code | `scripts/lib/claudemd.js`, `sweep.js` |
| Frontmatter: `paths`; `dolph:` id, said_by, said_at, why, until, match, forbid, enforce, retired_at, retired_why | `scripts/lib/rules.js` |
| `until`: `date:`, `merged:`, `gone:`, `exists:`, free text | `scripts/lib/rules.js`, `retire.js` |
| `merged:` needs a merge commit; missing branch is only proposed | `scripts/lib/retire.js`, `skills/remember/SKILL.md` |
| Stale: `paths` matching no file, or a backticked path in the text that is gone: proposed, never retired alone | `scripts/lib/retire.js` |
| Limits: rule text 400; 20 project-wide rules or 4,000 characters (note only); 50 failures; 2 breaks; 5 rules per injection | `rules.js`, `hygiene.js`, `failures.js`, `enforce.js`, `recall.js` |
| Redacted: `.env*` values of 6+ characters (root and 3 folders down, templates skipped), token shapes, private keys, Bearer and Basic headers, URL credentials, `*KEY/TOKEN/SECRET/PASSWORD/PASSWD/CREDENTIAL*=value` | `scripts/lib/redact.js` |
| Stored files re-redacted at SessionStart and Stop; a direct edit putting a secret in a memory file is denied; hook output is redacted | `scripts/lib/sweep.js`, `scripts/hook.js` |
| Only child process is local `git`; no network module; no model call | `scripts/lib/git.js`, `tests/guards.test.js` |
| State, not committed: break counts, failures, kept proposals, rules already shown per session | `state.js`, `enforce.js`, `failures.js`, `retire.js`, `recall.js` |

## 3.1 What the real runs did differently from design.md

- Day 1: Claude left the `.env` value out of the rule by itself, so `[redacted]` for it is shown by the replay, not the real run.
- The database step is `node scripts/db.js up`, not Docker, so the story needs no containers.
- Day 3: the failing command was `pnpm test`, reached through the `git push` rule. Claude left `forbid` off the lesson.
- Day 4: the second `npm install` is itself denied, not the third.
- Day 5: the size note was seen on a copy of the project with filler rules.
- The direct `Write` of a token was not tried in a real run; the replay checks it.

## Plugin weaknesses seen (not changed: out of scope)

- The Stop hook asks for `forbid` on the failing command even when the same command later worked after a setup step.
- A failed `ls`/`head` chain was paired with a later `git` command and offered as a lesson.

## 4.3 Second run, following the story

- Day 3 showed no lesson: the database was started before the first test run, and `pnpm test | tail` exits 0. Story and README now say so.
- Day 6: Claude had pushed to a feature branch, so `redesign` was not in `main` and the rule rightly stayed. After `main` took the branch, SessionStart retired it.
- Day 2: a Read came before the write, so the rule arrived without a hold. Story now says so.
- Files matched the README; no `.env` value or token in any stored file.
- Plugin weakness, not changed: a failure behind a pipe is not logged.

## 4.2 Install

Two-step and `--marketplace` forms tried with a local path under a throwaway `CLAUDE_CONFIG_DIR`. The GitHub form waits for the push.
