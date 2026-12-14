---
name: tidy
description: Check the saved project rules for duplicates, contradictions and bloat, and fix what the user approves. Use when the user asks to tidy, clean up or dedupe the rules or project memory, or when the session start says the rules are over their limits.
---

# Tidy the rules

1. Run the report. It only reads and needs no permission.

   The script is `scripts/tidy.js` in this plugin: two folders up from this skill's base directory. Replace `<base directory>` with the path shown as "Base directory for this skill", and run exactly this shape:

   ```bash
   node "<base directory>/../../scripts/tidy.js"
   ```

2. If it says the rules are tidy, tell the user and stop.
3. Judge each related pair: duplicate, contradiction or distinct. The report only says they share a word. For a distinct pair, propose no change.
4. For each real finding propose one action, and wait for the user:
   - merge duplicates, or settle a contradiction: one new rule saved with a `replaces:` line per old rule, keeping their `why`;
   - shorten a long rule: save the shorter text with its `id` (send every field again);
   - retire a rule that is no longer wanted;
   - keep as it is.
5. Apply only what the user approves, with the dolph-mem:remember and dolph-mem:retire skills. Never edit or delete a rule file yourself.

A `CLAUDE.md` line that repeats or contradicts a rule: propose removing or updating it, and edit it only when the user agrees.
