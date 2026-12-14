---
name: remember
description: Save a lasting project decision, convention or rule to project memory, with who said it, when and why. Use when the user says "remember this", "from now on", "always", "never", "we decided", or states a convention that should hold in later sessions, says a saved rule was broken again, or asks to lift a block or allow a blocked action again. Not for one-off requests.
---

# Remember a decision

Save it now, in this session.

1. Write the rule as one or two imperative sentences that stand alone (no "as discussed").
2. `why`: the reason the user gave, or one that is plain from the conversation. If there is none, write `not stated`. Never invent one.
3. `said_by`: the user's name if you know it from the session, else leave it out (the command fills it).
4. Scope: when should the rule reach you? Set `paths` or `match`, never both.
   - About certain folders or files: `paths`, globs relative to the project root.
   - About a task ("when writing migrations…"): `match: prompt: <regex>`, tested on the user's prompt, ignoring case.
   - Before or when running a command ("before `git push`…"): `match: bash: <regex>`, tested on the command.
   - Otherwise neither: the rule applies to the whole project.
5. Check the rules already in your context for one on the same topic, even one that shares no words ("use yarn" and "install with pnpm only").
   - Same rule: pass its `id` to update it instead of adding a second one. An update replaces the whole rule, so send every field again.
   - Duplicate or contradiction: pass `replaces: <id>` (repeat the line for each). The old rule is retired.
   - A contradiction: ask the user whether to replace the old rule, and save nothing until they answer. Skip the question only when their message itself shows they are changing it ("from now on", "instead", "not yarn any more"). A new instruction that never mentions the old choice is not enough. Never leave two active rules that conflict.
   - `CLAUDE.md` counts too. A line there that says the same or the opposite must not stay beside the rule: remove that line (or bring it up to date and save no rule) with Edit, and tell the user. For an opposite, ask first as above.
6. `until`: only when the user names an end to the rule. Use a checkable kind when the end can be checked that way, so the plugin retires the rule by itself:
   - `date: 2027-01-31`: the rule holds through that day.
   - `merged: <branch>`: the branch is merged into the default branch with a merge commit.
   - `gone: <glob>`: no project file matches any more.
   - `exists: <glob>`: a project file matches.
   - Otherwise free text (`the client signs off`): you will be asked to check it with the user.
7. `forbid`: when the rule names an action that breaks it ("never run `npm test`", "don't edit `src/gen` by hand"), set it. Two breaks and the plugin blocks that action.
   - `forbid: bash: <regex>`, tested on the command. Use `\b`, and check it does not match what works (`\bnpm (test|run test)\b` leaves `pnpm test` alone).
   - `forbid: edit: <glob>`, tested on the file being edited or written.
   - `forbid` says what breaks the rule; `match` and `paths` say when to remind. "Run tests before `git push`" has a `match` and no `forbid`.
   - `enforce: block` only when the user asks for a hard block. When updating a blocked rule, keep `forbid` and `enforce: block`.
8. Never put a secret value in the rule. Describe it ("the Stripe key in .env").
9. Run the command below, then tell the user in one line what was saved and where.

The script is `scripts/remember.js` in this plugin: two folders up from this skill's base directory. Replace `<base directory>` with the path shown as "Base directory for this skill":

```bash
node "<base directory>/../../scripts/remember.js" <<'DOLPH'
text: Use pnpm, not npm.
why: The lockfile is pnpm-lock.yaml
paths: web/**
DOLPH
```

Instead of `paths`, a task rule has a line like `match: prompt: migration|schema`, and a command rule a line like `match: bash: git push`.

- Run exactly this shape, with nothing before or after it. It then needs no permission.
- One `field: value` per line, each value on one line. Not JSON.
- `text` and `why` are required. Optional: `said_by`, `said_at` (YYYY-MM-DD), `paths` (repeat the line for each glob), `match` (`prompt: <regex>` or `bash: <regex>`), `forbid` and `enforce` (step 7), `until` (step 6), `id`, `replaces` and `distinct`.
- `text` is at most 400 characters.
- Never write the input to a file first, and never write the rule file yourself: both skip secret redaction. If the command is rejected, reword the values and run it again, or tell the user.

## When the save lists related rules

Nothing was saved. Entries such as `CLAUDE.md:12` are the user's own lines: handle them as in step 5 (they take no `replaces`). Judge each listed entry, then run the command again with:

- `id: <id>`: it is the same rule, updated.
- `replaces: <id>`: the new rule makes it a duplicate or contradicts it. Repeat for each. For a contradiction, ask the user first, as in step 5.
- `distinct: yes`: only when every entry still listed is about something else. It can go with `replaces` when some are replaced and the rest differ.

## Lessons from a failure

When a command failed and something else worked (the Stop hook lists such pairs):

- `text`: one imperative sentence on what works here (`Run tests with pnpm test, not npm test.`).
- `why`: the command that failed, its error and what worked.
- `said_by: learned`.
- When it is about a command, `match: bash:` on the failing one (`match: bash: \bnpm (test|run)\b`). It must not match what worked.
- `forbid: bash:` on the same command, so repeating it gets blocked.
- No `forbid` when what worked runs the failed command again (`node db.js up && pnpm test` after `pnpm test`): the command still works, so only remind.
- A command that failed again and again with no fix: `match: bash:` only, no `forbid`.
- If a rule already covers it, pass that `id` to update it. Never add a second rule.
- Save nothing for a typo, a flaky network or a one-off slip.

## When the user says a rule was broken

"You ran npm again", "I told you not to edit that".

1. No saved rule covers it (for example, it is only a line in CLAUDE.md): save it first with a `forbid`.
2. Record one break with `scripts/break.js`, in exactly this shape (no permission needed), then tell the user the result:

```bash
node "<base directory>/../../scripts/break.js" <<'DOLPH'
id: use-pnpm-not-npm
DOLPH
```

3. If it says the rule has no `forbid`, ask the user what action breaks it, and save the rule by `id` with that `forbid`.

Only the user lifts a block. When they ask to, save the rule by `id` with every field again and `enforce: remind`. That also resets its break count.
