---
name: retire
description: Retire a saved project rule that no longer applies, or keep one that was proposed for retirement. Use when the user says a rule's condition is met ("that's merged now", "the redesign shipped"), that a rule is over ("we don't do that any more"), or answers a dolph-mem proposal from the session start.
---

# Retire or keep a rule

1. Find the rule's `id` in the dolph-mem index or proposal, or in `.claude/rules/dolph/` and `.claude/dolph/rules/`. If you are not sure which rule the user means, ask.
2. Decide from what the user said. Never retire on your own guess.
   - The condition is met, or the rule no longer applies: `retire: <id>`.
   - It still applies: `keep: <id>`. It is not proposed again until the rule changes.
3. If the rule should change rather than end (the code moved), update it with the dolph-mem:remember skill instead.
4. Run the command below once per rule, then tell the user in one line what happened.

The script is `scripts/retire.js` in this plugin: two folders up from this skill's base directory. Replace `<base directory>` with the path shown as "Base directory for this skill":

```bash
node "<base directory>/../../scripts/retire.js" <<'DOLPH'
retire: no-edit-legacy-checkout
why: The redesign shipped
DOLPH
```

- Run exactly this shape, with nothing before or after it. It then needs no permission.
- One `retire:` or `keep:` line, and one `why:` line with the user's reason. Never put a secret value in it.
- Never move or delete the rule file yourself.
- A retired rule's text may still be in your context. Ignore it from now on.
- The retired file stays in `.claude/dolph/retired/`; moving it back restores the rule.
