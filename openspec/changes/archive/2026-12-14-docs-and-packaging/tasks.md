# Tasks

## 1. README

- [x] 1.1 Collect the facts the README states from `solution/scripts`, `solution/hooks/hooks.json`, `solution/skills/*/SKILL.md` and `openspec/specs/*/spec.md`: paths written, committed or local, hook events, skills, frontmatter fields, `until` kinds, limits (400 characters, 20 rules or 4,000 characters, 50 failures, two breaks), redacted shapes; verify by listing each fact with the file it came from in the apply notes
- [x] 1.2 Replace `README.md` with the plugin's own, in the order of design.md decision 1 (pitch, six jobs, install, what it writes where, rule file example, skills, privacy: secrets, no network, no model call, how it works, tests, limits, extensions); verify `./check` shows `PASS README.md` and the file has no `# Dolph mem` heading
- [x] 1.3 Check every README claim against the facts from 1.1 and fix any mismatch; verify every path the README names exists in the code (`grep` each one in `solution/scripts`) and `grep -rnE 'https?://|net|http|fetch' solution/scripts` finds no network call the README does not mention

## 2. Manifests and license

- [x] 2.1 In `solution/.claude-plugin/plugin.json` set `version` `1.0.0`, `author.name`, `repository`, `homepage`, `license` `MIT`, `keywords` (no email); in `.claude-plugin/marketplace.json` replace the placeholder plugin description; verify `claude plugin validate solution` and `claude plugin validate .` pass
- [x] 2.2 Add an MIT `LICENSE` at the root with the year 2026 and the owner name; verify the README's license line matches it

## 3. Demo script

- [x] 3.1 Under `./try-plugin` on a separate git project built as `tasklist-api` (design.md decision 5), play days 1 to 6 with Claude and save the transcript excerpts and the lines Claude wrote (rule saves, the lesson); verify each day shows what design.md says, and the `.env` value appears in stored files only as `[redacted]`
- [x] 3.2 Write `docs/demo/replay.js` (design.md decision 6): temp project, days 1 to 6 with the inputs and Claude lines from 3.1, Markdown output per day, `--keep`, non-zero exit on a failed step, fake token assembled at run time; verify `node docs/demo/replay.js` exits 0, the temp folder is gone afterwards, `--keep` leaves it, and its output holds no `.env` value and no full token
- [x] 3.3 Write `docs/story.md`: intro (who, what project, how to replay), the six days with moment, transcript excerpt from 3.1, file snapshot pasted from 3.2's output, Secrets side boxes; verify every feature group in design.md decision 5 appears, and each snapshot matches the replay output except dates and names
- [x] 3.4 Add the Mermaid diagrams: architecture, rule lifecycle, sequences for days 3 and 4; verify each renders (GitHub preview or `npx -y @mermaid-js/mermaid-cli` on a scratch copy) and names only real hooks, paths and states
- [x] 3.5 Link the story from the README with one line per day and the replay command; verify the links resolve

## 4. Verification

- [x] 4.1 Run `node --test solution/tests/*.test.js`; verify all pass (no plugin code changed)
- [x] 4.2 Install from the local marketplace: in a scratch project run `claude plugin marketplace add <this repo>` and `claude plugin install dolph-mem@dolph-mem` (or the `/plugin` forms); verify the plugin lists as installed and its three skills show; remove it afterwards. Drop from the README any install form that fails
- [x] 4.3 Under `./try-plugin` on a fresh separate git project, follow `docs/story.md` day by day; verify each day shows what the story says and each named file holds what the README says it holds (no secret: the `.env` value appears only as `[redacted]`). Fix the story or README where they differ
- [x] 4.4 Rerun `node docs/demo/replay.js` after all edits; verify exit 0 and that the story's snapshots still match
- [x] 4.5 Run `./check`; verify no FAIL and `PASS no secrets`

## Workflow follow-up

- Archive the change with the archive workflow after 4.5.
- User: commit, push to `amautave/claude-code-dolph-mem`, make the repo public, retest `/plugin marketplace add amautave/claude-code-dolph-mem`, submit in the hackathons app.
