# Tasks

## 1. Candidate filter and size logic

- [x] 1.1 Write `solution/scripts/lib/hygiene.js` with `words` (stop list, 3+ characters, one trailing `s`), `related(all, text, ignoreIds)` (rules sharing at least one topic word, ranked by shared count then id), `pairs(all)` (related pairs, ranked), `sizeNote(all)` (project-wide count over 20 or text over 4,000 characters) and the limit constants; verify in `solution/tests/hygiene.test.js` (`Use pnpm, not npm.` is related to `Always use pnpm instead of npm.` and to `Use npm, not pnpm.`; two `src/api` rules about different things are related; `Write commit messages in English.` is not; `use`, `not`, `never`, `always` alone never relate two rules; ignored ids are left out; ranking puts more shared words first; 21 project-wide rules give a note naming 21 and 20; 30 folder rules and 2 project-wide rules give none)
- [x] 1.2 Add the 400-character text cap to `rules.save` in `solution/scripts/lib/rules.js`; verify in `solution/tests/rules.test.js` (401 characters refused with the limit in the error and no file; 400 characters saved)

## 2. Save command

- [x] 2.1 Let `parseFields` in `solution/scripts/lib/fields.js` take a list of repeatable keys, and update its callers; verify the existing `remember.test.js` and `retire-command.test.js` still pass
- [x] 2.2 In `solution/scripts/remember.js`: read `replaces` (repeatable) and `distinct`; validate before writing (`distinct` only `yes`, each replaced id active, no replaced id equal to `id`); unless `distinct: yes`, refuse when related rules exist, listing the top 5 with ids and texts, the count of the rest, and the request to judge each with the three answers, without echoing the new text; save; retire each replaced id with `replaced by <new id>`; print `saved <id> <path>` plus `; retired <ids>`; verify in `solution/tests/remember.test.js` (duplicate refused with no file; contradiction refused; one shared topic word refused; unrelated saved; 8 related rules list 5 and say 3 more; output does not hold the new text; `id` update not checked against itself but refused against a third rule; `distinct: yes` saves; `distinct: yes` with `replaces: a` retires `a` and leaves `b`; `distinct: no` refused; one and two `replaces` retire with `retired_why`; unknown `replaces` and `replaces` equal to `id` change nothing; a `ghp_` token in `why` of a replacing rule is `[redacted]`)

## 3. Tidy command, approval and skills

- [x] 3.1 Write `solution/scripts/tidy.js` (read-only report: top 10 related pairs with texts and a count of the rest, rules over the cap, totals over the limits, or `dolph-mem: rules are tidy.`); verify in `solution/tests/tidy.test.js` (pair listed, 15 pairs list 10 and say 5 more, hand-written 600-character rule named, clean project says tidy, no file in the project changes)
- [x] 3.2 Extend `solution/scripts/lib/approve.js` to the `dolph-mem:tidy` skill and the exact tidy command in both path spellings; verify in `solution/tests/approve.test.js` (bare tidy command approved; tidy with an argument, `; ls` after it, or a heredoc not approved; remember and retire cases unchanged) and in `solution/tests/failures.test.js` that a refused save and the tidy command are not logged as failures
- [x] 3.3 Write `solution/skills/tidy/SKILL.md` (run the command, judge each pair as duplicate, contradiction or distinct, propose one action per real finding, apply only approved ones with the remember and retire skills, stop when tidy) and add to `solution/skills/remember/SKILL.md` the check-the-rules-in-context-first step and how to judge listed related rules (`id` same rule, `replaces` duplicate or contradiction, `distinct: yes` only when every listed rule is about something else, confirm a contradiction with the user unless they just stated the change); verify `claude plugin validate solution` reports no errors

## 4. SessionStart

- [x] 4.1 In `solution/scripts/hook.js` SessionStart, append `hygiene.sizeNote` after the index and retirement report, failing open; verify in `solution/tests/hook.test.js` (21 project-wide rules give the note with `/dolph-mem:tidy` and no file changes; 5 short rules give none; a broken rule file does not stop the index)
- [x] 4.2 Run `node --test solution/tests/*.test.js`; verify all pass, including `guards.test.js` (no write outside `lib/write.js`, no network modules)

## 5. Integration under ./try-plugin (separate git project)

- [x] 5.1 Contradiction on save: in a separate git project, have Claude save "use npm for installs", then in a new session say "from now on use pnpm, not npm"; verify the first save lists the npm rule, Claude judges it a contradiction and saves with `replaces:`, only the pnpm rule is active, the npm rule is in `.claude/dolph/retired/` with `replaced by`, and no permission was asked
- [x] 5.2 Distinct rules: save two rules about `src/api` that differ (auth headers, error format); verify the second save lists the first, Claude judges them distinct and saves with `distinct: yes`, and never retires one on its own
- [x] 5.3 No shared word: with a `use yarn` rule saved, say "install with pnpm only"; verify Claude notices the conflict from its context and asks whether it replaces the yarn rule, and two conflicting rules are never both active. Record in design.md (Risks) how many extra save calls 5.1 to 5.3 needed, and whether the one-word filter was too noisy
- [x] 5.4 Tidy: write two near-duplicate rule files and one 600-character rule by hand, run `/dolph-mem:tidy`; verify the report shows both findings with no permission prompt, Claude judges the pair, proposes a merge and a shorter rule, and applies only what is approved
- [x] 5.5 Size nudge: add 21 short project-wide rules by hand, start a new session; verify Claude mentions the size and suggests `/dolph-mem:tidy`, and no file changed
- [x] 5.6 Verify `git status` in the test project shows only rule and retired files and no `.dolph/` content; then update the `Memory design` lines in `openspec/config.yaml` context with the related-rule check judged in session (`id`/`replaces`/`distinct`) and the limits, run `node --test solution/tests/*.test.js` and `./check`; verify all tests pass and `./check` shows no FAIL except the README one expected until change 9

## Workflow follow-up

- Archive the change after review.
