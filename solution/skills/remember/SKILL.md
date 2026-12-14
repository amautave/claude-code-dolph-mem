---
name: remember
description: Save a lasting project decision, convention or rule to project memory, with who said it, when and why. Use when the user says "remember this", "from now on", "always", "never", "we decided", or states a convention that should hold in later sessions. Not for one-off requests.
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
5. If a rule already in your context covers this decision, pass its `id` to update it instead of adding a second one. An update replaces the whole rule, so send every field again.
6. Never put a secret value in the rule. Describe it ("the Stripe key in .env").
7. Run the command below, then tell the user in one line what was saved and where.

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
- `text` and `why` are required. Optional: `said_by`, `said_at` (YYYY-MM-DD), `paths` (repeat the line for each glob), `match` (`prompt: <regex>` or `bash: <regex>`), `until` (when the rule stops applying, if the user said so) and `id`.
- Never write the input to a file first, and never write the rule file yourself: both skip secret redaction. If the command is rejected, reword the values and run it again, or tell the user.
