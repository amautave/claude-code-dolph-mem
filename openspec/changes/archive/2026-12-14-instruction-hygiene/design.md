# Design

## Context

After change 5 the plugin has `rules.save/list` over two active folders, `retire.retire(root, id, why)` that moves a rule to `.claude/dolph/retired/`, a `remember.js` command fed by a `'DOLPH'` heredoc, and `approve.js` that lets the remember and retire commands run without a prompt. `parseFields` allows one repeatable key (`paths`). The remember skill already says "update by id if a rule covers this", but nothing checks it. `recall.isWide` tells a project-wide rule (no `paths`, no `match`). See proposal.md for why.

## Goals / Non-Goals

**Goals:**
- A new rule on the same topic as an old one never lands without a judgment.
- The plugin only finds candidates, with a cheap, local, deterministic filter that errs toward listing too many. The Claude in the session judges them, and the user when it is a real change of mind. The plugin applies the answer.
- No new storage: replaced rules use the retired folder.

**Non-Goals:**
- Any model call by the plugin to find or judge related rules.
- Recording "these two are distinct" so tidy stops listing them. Tidy may list the pair again; the user can say keep again.
- Shortening or merging rules automatically.
- Checking the user's own `CLAUDE.md` lines.

## Decisions

### What is written, and where

| What | Where | Writer |
|---|---|---|
| New or replacing rule | `.claude/rules/dolph/<id>.md` or `.claude/dolph/rules/<id>.md`, as today | `rules.save` → `safeWrite` |
| Replaced rule | `.claude/dolph/retired/<id>.md`, `retired_why: "replaced by <new id>"` | `retire.retire` → `safeWrite`, then `safeRemove` |

Nothing else is written. Both paths already redact field by field before writing, so a token in a replacing rule's `why` is masked. The related-rule list and the tidy report go to stderr and stdout only. They print texts of rules already on disk, which were redacted when saved. The refused new text is not echoed back. No `state.json` change.

### Who judges: Claude in the session, the plugin only filters

The user chose this on 2026-12-14, after an analysis of three options:

| Option | Finds | Judges | Cost |
|---|---|---|---|
| Deterministic only (first draft) | word overlap, strict threshold | the threshold | misses contradictions worded differently, false refusals |
| **Loose filter + Claude in session** | topic word overlap, loose | Claude, with the conversation in context | one extra save call when a candidate exists |
| Small model call from `remember.js` | Haiku over all rules | Haiku, rule texts only | auth and network under `./try-plugin` (no API key with a subscription login; `claude -p` would load this plugin and its hooks again), 3–10 s per save, README entry, redaction before sending, tests need a fake model |

The middle option needs no network and no key, and its judge knows why the user is saying this. The plugin's filter only needs good recall, because a false candidate costs one `distinct: yes`. Precision comes from Claude.

### Candidate filter: topic words

`hygiene.words(text)`: lowercase, split on anything that is not a letter or digit, keep words of 3 or more characters, drop a short stop list (`the`, `and`, `use`, `not`, `never`, `always`, `instead`, `rather`, `than`, `with`, `for`, `from`, `when`, `this`, `that`, `all`, `any`, `only`, `must`, `should`, `don`, `before`, `after`, `file`, `files`, `code`, …), strip one trailing `s`. A rule is a candidate when it shares **at least one** word with the new text. Candidates are ranked by shared word count (then id), and the save output shows the top 5 and says how many more there are.

`use`, `not`, `never` and `always` are dropped on purpose: they are the words that make a contradiction, so they say nothing about the topic. "Use pnpm, not npm." and "Use npm, not pnpm." both reduce to `{pnpm, npm}`.

All active rules are compared, whatever their scope: a folder rule "in `web/` use yarn" and a project-wide "use pnpm" can still conflict.

The refusal (exit 1, on stderr, so Claude sees it as a failed save) reads:

```
dolph-mem: not saved yet. These rules may be on the same topic. Judge each one:
- use-pnpm-not-npm: Use pnpm, not npm.
- ...and 3 more related rules
Then run the save again with one of:
- id: <id>          the same rule, updated
- replaces: <id>    the new rule replaces it (duplicate or contradiction), repeat for each
- distinct: yes     every listed rule is about something else
```

A refused save is not logged as a failure by change 5: `failures.skip` already ignores the plugin's own commands (`isOwnCommand`). The tidy command joins that check through `approve.js`.

Alternatives: the strict overlap threshold of the first draft (fewer extra calls, but the plugin then decides, and still misses rewordings). Listing all rules when there are few (catches no-shared-word contradictions in small projects, but refuses nearly every save). Refusing only within the same scope (misses folder vs project conflicts).

### Save flow in `remember.js`

1. Parse fields. `parseFields` takes a list of repeatable keys: `paths` and `replaces`. New keys: `replaces`, `distinct`.
2. Validate before any write: `distinct` is absent or `yes`; each `replaces` id is an active rule; no `replaces` equals `id`.
3. Unless `distinct: yes`: look for candidates among every active rule except `id` and the `replaces` ids. Any candidate: exit 1 with the list above. `distinct: yes` may come with `replaces` (some listed rules replaced, the rest distinct).
4. `rules.save` (now also refuses text over 400 characters; the command checks the length before step 3, so a long rule is told the limit at once).
5. For each `replaces` id: `retire.retire(root, rid, 'replaced by <saved id>')`.
6. Print `saved <id> <path>`, plus `; retired <ids>` when some were replaced.

The check lives in the command, not in `rules.save`, because only the command is a "new decision" moment. `retire` and SessionStart write rules too and must not be refused.

The length cap lives in `rules.save`, so every writer of a new rule gets it. 400 characters is about three sentences, already more than the remember skill's "one or two sentences".

### Size nudge

In SessionStart, after the index: project-wide rules are `all.filter(recall.isWide)`. Over 20 rules or over 4,000 characters of text in total adds one line: `dolph-mem: N project-wide rules, M characters (limits 20 and 4000). They load every session. Suggest /dolph-mem:tidy to the user.` Folder, task and moment rules load only when they match, so they are not counted. The limits are constants in `lib/hygiene.js`.

### Tidy command and skill

`scripts/tidy.js` takes no input and only reads. It prints three sections, each left out when empty: related pairs (same filter as on save, ranked by shared words, top 10 and a count of the rest), rules over the cap, and totals over the limits. Pairs, not connected groups: with a one-word filter, groups would chain most rules of a project into one. Empty report: `dolph-mem: rules are tidy.`

`approve.js` approves the tidy skill and a Bash command that is exactly `node "<script>"` for the tidy script, in both spellings used for the others (plugin root, and skill base directory plus `../..`). Nothing may follow it.

The skill: run the command, judge each pair (duplicate, contradiction or distinct; say nothing more about distinct ones), then for each real finding propose one action to the user (merge with `replaces`, shorten with `id`, retire, or keep). Apply only what the user approves. If the report is tidy, say so and stop.

## Risks / Trade-offs

- [Many false candidates: a project where most rules mention `src` or `test`] → one extra save call each time, answered with `distinct: yes`. If it proves noisy under `./try-plugin`, raise the filter to 2 shared words; the spec scenarios still hold except "One shared topic word is enough".
- [Claude answers `distinct: yes` by reflex] → the output asks it to judge each listed rule, and the skill says to use `distinct` only when every listed rule is about something else. Checked under `./try-plugin`.
- [False negative: contradiction with no shared topic word] → the filter cannot see it. Project-wide rule texts are in Claude's context (loaded natively) and scoped ones are in the index, so the skill asks Claude to check them before saving.
- [Claude's judgment differs between runs] → accepted: that is the point of judging. Tests cover the filter and the three answers, not the judgment.
- [Replace is not atomic: the new rule is saved, then a retire fails] → the command exits 1 and names the rule it could not retire. Both rules are active, and running the retire skill finishes the job. Validation before the save makes this rare (only a file system error).
- [Tidy lists a pair the user already kept] → accepted for now (see Non-Goals). The user says keep again.
- [Hand-written rule over 400 characters] → it still loads. Updating it by id is refused until it is shorter. Tidy names it.
- Live runs under `./try-plugin` (2026-12-14): 5.1 and 5.3 needed no extra save call, 5.2 needed one. The one-word filter was not noisy with under 5 rules; larger projects are untested.
- In 5.1 Claude saw the old rule in context and sent `replaces:` on its first call, so the refusal list did not appear live there. 5.2 and the unit tests cover the list.
- In 5.3 Claude first replaced the yarn rule without asking. The skill wording was tightened; three reruns of "Remember: install with pnpm only." asked and saved nothing.
- Not verified: with the final wording, the bare "install with pnpm only" never reached a save, because Claude tried to run the install. The tidy skill's "keeping their `why`" line was added after the live merge and has not been run live.
