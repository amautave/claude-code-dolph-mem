# Design

## Context

After change 3 the plugin has `rules.save/list/remove` over two folders, `recall.globRegExp`, `state.read/write`, a `remember.js` command with a heredoc that runs without a permission prompt, and a SessionStart handler that resets `seen` and prints the index. `until` is stored as free text and nothing reads it. Claude Code loads `.claude/rules/dolph/` natively at session start. It is not yet checked whether a file moved away during the SessionStart hook is still loaded in that session. See proposal.md for why.

## Goals / Non-Goals

**Goals:**
- Retire only when sure. Anything uncertain becomes a proposal, or nothing.
- SessionStart stays fast: a few local git calls with short timeouts, one file list, no network, no model call.
- The user decides every judged retirement. The plugin acts alone only on a checkable `until`.

**Non-Goals:**
- Re-checking conditions during the session. Mid-session retirement goes through the retire skill when the user says so.
- Detecting squash or rebase merges as met. These fall back to a proposal once the branch is deleted.
- Stale checks on `match` patterns. They are regexes on prompts and commands, not on code.

## Decisions

### What is written, and where

| What | Where | Writer |
|---|---|---|
| Retired rule | `<project>/.claude/dolph/retired/<id>.md`, same format plus `retired_at`, `retired_why` | `lib/retire.js` → `safeWrite`, then `safeRemove` of the active file |
| Kept rules | `<project>/.dolph/state.json`, key `kept`: list of `"<id>#<8-hex sha1 of text, paths, until>"` | `lib/retire.js` → `state.write` |

Both go through the single redacting write path. The retired file is rebuilt with `rules.serialize` from the parsed rule. It is not a byte copy, so `retired_why` and every old field are redacted again on the way out. `safeWrite`'s allow-list gains `.claude/dolph/retired/` only. `kept` holds no text. It is a list, not an id-keyed map: redaction would take an id such as `api-key` for a secret's name and mask its hash. `retired_at` and `retired_why` join `rules.FIELDS` so the retired file reads back with `rules.parse`. `rules.list` still reads only the two active folders, so retired rules never reach recall, the index or later checks. The free-id check in `rules.save` also looks in `retired/`.

Alternative: delete the file. The user chose the retired folder on 2026-12-14, because it keeps the reason in the repo and can be moved back by hand.

### Until kinds

Parsed with `/^(date|merged|gone|exists):\s*(.*)$/`. Any other text is free text. `rules.save` validates a recognised kind: `date` must be a real `YYYY-MM-DD` (round-trips through `Date`), and `merged`, `gone` and `exists` need a non-empty value. So every writer gets the check, as for `match`.

| Kind | Met when | Can't check |
|---|---|---|
| `date: D` | today's UTC date > D (the rule holds through D) | never |
| `merged: B` | B's tip is an ancestor of the default branch, and not on its first-parent history | not a git repo, git error or timeout: no action. B not found: proposal |
| `gone: G` | the file list is complete and no entry matches G | incomplete list: no action |
| `exists: G` | some entry matches G | incomplete list: no action |
| other text | Claude asks the user | – |

The user chose checkable kinds plus free text on 2026-12-14. Free text alone would mean Claude asks about dates and branches that the plugin can answer itself. Kinds alone would lose "until the client signs off".

**Merged.** Default branch: `git symbolic-ref refs/remotes/origin/HEAD`, else local `main`, else `master`, else `HEAD`. Branch ref: `B`, else `origin/B` (`git rev-parse --verify --quiet`). Met: `git merge-base --is-ancestor <tip> <base>` succeeds and `<tip>` is not in `git rev-list --first-parent <base>`. The first-parent rule stops a branch that was just created from `main`, with no commits of its own, from counting as merged. Every git call has `timeout: 2000`, as `remember.js` already uses. If B is the default branch itself, it is treated as not found (proposal), because "merged into itself" means nothing.

### File list for globs and stale checks

`git ls-files --cached --others --exclude-standard` (timeout 2 s), so ignored folders such as `node_modules` don't count. Outside git: a walk that skips `.git`, `node_modules` and dot-folders, and stops at 20,000 entries. A list that stops at the cap, or a git call that fails, is **incomplete**. Then `gone:` and stale checks do nothing, and `exists:` still counts a hit it found. Files deleted but still in the git index are subtracted (`ls-files --deleted`). An empty git list falls back to the walk, so an outer repository that ignores the project cannot make everything look gone. Globs use `recall.globRegExp` and also match folders (`gone: src/old` means `src/old/**`). The walk skips dot folders and `node_modules`, so outside git nothing under those is called missing. A literal `gone:`/`exists:` path that is on disk counts even when git ignores it. The git call lives in `lib/git.js`, shared with `remember.js`. A folder reference (`src/legacy/`) exists when any entry starts with it. The file list is built once per SessionStart and only when some rule needs it.

### Stale checks

- `paths`: every glob of the rule matches no entry. One matching glob is enough to keep the rule.
- Backticked references in the text: tokens in single backticks that match `/^[\w@.\-/{}*]+$/`, hold a `/` or end in `.<1–6 alphanumerics>`, and are not URLs. A token with `*` or `{` is tested as a glob. Any other token must exist on disk or match an entry or folder. Also skipped: tokens starting with `/` (routes) or `@` (packages), and the file an `exists:` rule waits for. A bare name (no `/`) is looked for anywhere in the project, and only when the project has files with that extension, so `console.log` is not a missing file. Tokens such as `npm test` (space) or `run()` (parentheses) are never checked.
- Rules with a `match` get only the backtick check.

A stale rule is only ever proposed, never retired. The user chose this on 2026-12-14: code moving is a signal, not proof.

### SessionStart flow

1. `rules.list`. For each rule with a checkable `until` that is met: retire it with `retired_why: "<until> (met)"`. Collect the retirements.
2. For the rest: free-text `until`, `merged:` branch not found, or stale. Skip a rule whose `kept[id]` equals its current hash. Collect the proposals.
3. Drop `kept` entries for ids that no longer exist (bounds the map).
4. List again, then reset `seen` and build the index as before, so retired rules are left out.
5. Output: the index, then `dolph-mem: retired (condition met), no longer apply: …` with `- <id>: <text> (until: <until>)`, then `dolph-mem: these rules may no longer apply. Ask the user about each, then retire or keep it with the dolph-mem:retire skill:` with `- <id>: <text> — <reason>`. At most 5 proposals in full, then `also: <ids>`.

This runs on every SessionStart source. After a `compact` or `clear`, the proposals are shown again, which is right: the context that held them is gone. Any throw in steps 1–3 is caught per rule, so one bad rule does not stop the index.

### Retire command and skill

`scripts/retire.js` reads `field: value` lines, like `remember.js`: either `retire: <id>` or `keep: <id>`, plus `why`, and exactly one of the two. Retire prints `retired <id> .claude/dolph/retired/<id>.md`, keep prints `kept <id>`. Both fail loudly with a non-zero exit, so Claude sees a failed call. `approve.js` adds `retire.js` (both path spellings) and the skill `dolph-mem:retire` to what it approves, with the same heredoc shape and checks.

`skills/retire/SKILL.md` covers when to use it ("that's merged now", "we don't do that any more", or a proposal from the session start), how to find the id (index or proposal; ask the user if unsure), and running the command with the user's reason. It tells Claude that the retired rule's text may still be in its context and must now be ignored.

The remember skill gains an `until` bullet with the four kinds and one free-text example.

## Risks / Trade-offs

- [A rule retired during SessionStart may already be loaded natively for this session] → Spike 1.1 (2026-12-14, `./try-plugin -p`): a rule moved by a SessionStart hook is not in the new session's context, so native loading happens after the hook on `startup`. `resume`, `compact` and `clear` were not tested and an old context can still hold the text, so the output keeps saying it no longer applies.
- [Fast-forward merge is never detected while the branch exists] → Accepted. The remember skill prefers `merged:` for merge-commit workflows, and a deleted branch turns into a proposal.
- [False stale from version strings such as `v1.2`] → Proposal only. Keeping the rule silences it until the rule changes.
- [Large repo slows SessionStart] → Lists only when needed, git timeout 2 s, walk cap 20,000. An incomplete list makes no claim.
- [Retiring the wrong rule mid-session] → The skill asks when the id is unclear. The retired file stays in git and can be moved back.

## Migration Plan

None. Existing rules without `until` are unaffected, and a free-text `until` saved before this change becomes a proposal. Rollback: revert, and move files from `.claude/dolph/retired/` back by hand if wanted.
