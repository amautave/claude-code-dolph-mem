# Tasks

## 1. Before coding

- [x] 1.1 Spike under `./try-plugin` on a separate git project: put a project-wide rule in `.claude/rules/dolph/`, make a throwaway SessionStart hook that moves it out, and start a session. Verify whether Claude still has the rule's text. Record the result in design.md (Risks) and keep the "no longer applies" wording either way

## 2. Store: until format and retired folder

- [x] 2.1 Allow `.claude/dolph/retired/` in `solution/scripts/lib/write.js`; verify in `solution/tests/write.test.js` that `.claude/dolph/retired/x.md` is written and `.claude/dolph/other.md` is still refused
- [x] 2.2 In `solution/scripts/lib/rules.js`: add `RETIRED` folder, `retired_at`/`retired_why` to `FIELDS`, `until` kind validation in `save` (real `YYYY-MM-DD` date, non-empty branch or glob; free text passes), and the free-id check over the retired folder; verify in `solution/tests/rules.test.js` (bad date and empty `gone:` refused with no file change, free text saved, id clash with a retired rule gets a new id, `list` ignores retired files)
- [x] 2.3 Verify in `solution/tests/remember.test.js` that `until: date: 2026-13-45` exits non-zero with no file and that the error names the `until` formats

## 3. Retirement logic

- [x] 3.1 Write `solution/scripts/lib/retire.js` condition checks: `date` (today UTC > date), `gone`/`exists` over a file list (git `ls-files --cached --others --exclude-standard`, else capped walk, with an `incomplete` flag), and `merged` (default branch lookup, local or `origin/` ref, ancestor and not first-parent, 2 s timeouts); verify in `solution/tests/retire.test.js` with real temp git repos (merge commit is met, new branch at main is not met, missing branch is "not found", no git is "unknown", fast-forward is not met, incomplete list never says gone)
- [x] 3.2 Add stale checks to `lib/retire.js`: `paths` matching no entry, and backticked path-like tokens that are not an entry, a folder prefix or a glob hit; verify in `retire.test.js` (emptied folder, moved file named, `npm test`, `run()` and URLs not checked, one matching glob keeps the rule)
- [x] 3.3 Add `retire(root, id, why)` (serialize to the retired folder with `retired_at` and `retired_why`, then remove the active file) and `keep(root, id)` (store `kept[id]` = 8-hex hash of text, paths and until via `lib/state.js`, drop ids that no longer exist); verify in `retire.test.js` (retired file reads back with every field, active file gone, a `ghp_` token in `why` is `[redacted]`, a kept rule is skipped until its paths change, a met checkable `until` still retires a kept rule)

## 4. Command, approval and skills

- [x] 4.1 Write `solution/scripts/retire.js` (`retire: <id>` or `keep: <id>`, plus `why`, exactly one of the two, loud failure); verify in `solution/tests/retire-command.test.js` (retire output and file, keep output and state, unknown id exits non-zero with no change, both or neither of `retire`/`keep` refused)
- [x] 4.2 Extend `solution/scripts/lib/approve.js` to the retire script (both path spellings) and skill `dolph-mem:retire`; verify in `solution/tests/approve.test.js` (retire heredoc approved; text after `DOLPH`, unquoted heredoc and other scripts not approved)
- [x] 4.3 Write `solution/skills/retire/SKILL.md` (when to retire or keep, finding the id, the command shape, ignore the retired text from now on) and add the `until` kinds to `solution/skills/remember/SKILL.md`; verify `claude plugin validate solution` reports no errors

## 5. SessionStart

- [x] 5.1 In `solution/scripts/hook.js` SessionStart: retire met rules, collect proposals (free text, branch not found, stale, minus kept), then list again for the `seen` reset and the index, and print the retired and proposal sections with the 5-item cap; catch errors per rule; verify in `solution/tests/hook.test.js` (date passed retires and is named, today does not, free text proposed and unchanged, stale proposed with the missing path, kept not proposed, 7 proposals show 5 and name 2, nothing met and nothing stale gives the index only, a rule file that throws does not stop the index)
- [x] 5.2 Run `node --test solution/tests/*.test.js`; verify all pass, including `guards.test.js` (no write outside `lib/write.js`, no network modules; the git child process is allowed as in `remember.js`)

## 6. Integration under ./try-plugin (separate git project)

- [x] 6.1 Met condition: save a rule with `until: date: <yesterday>` and one with `until: gone: src/old/**`, delete `src/old/`, start a new session; verify both are in `.claude/dolph/retired/` with `retired_at` and `retired_why`, and Claude says they no longer apply when asked
- [x] 6.2 Merged branch: save `don't touch src/checkout until the redesign branch is merged`; verify the remember skill writes `until: "merged: redesign"`. Merge `redesign` into `main` with `--no-ff`, start a new session, and verify the rule is retired
- [x] 6.3 Stale and free text: save a folder rule on `src/legacy/**` and a rule with free-text `until: the client signs off`; remove `src/legacy/`, start a new session; verify Claude raises both proposals, and that answering "keep the legacy one, the client signed off" keeps one and retires the other with no permission prompt. Then start another session and verify the kept rule is not proposed again
- [x] 6.4 Mid-session: with a free-text rule, tell Claude `the redesign shipped today`; verify it retires the rule with the retire skill and no permission prompt
- [x] 6.5 Verify `git status` in the test project shows `.claude/dolph/retired/` files and no `.dolph/`, and that `.dolph/state.json` `kept` holds only ids and hashes
- [x] 6.6 Update the `Memory design` lines in `openspec/config.yaml` context with the retired folder and the `until` kinds; then run `node --test solution/tests/*.test.js` and `./check`; verify all tests pass and `./check` shows no FAIL except the README one expected until change 9

## Workflow follow-up

- Archive the change after review.
