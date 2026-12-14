# A week with dolph-mem

Sam works on `tasklist-api`, a small made-up Node app with `src/api/`, `src/legacy/checkout/`, `migrations/` and a `.env` holding a made-up password. Each day below is a session, and each shows one job of the plugin. Secrets show up along the way.

- **Claude quotes** come from a real `./try-plugin` run, shortened with `…`.
- **File snapshots** come from the replay. Dates and `said_by` differ on your run.
- **Replay it yourself** in a few seconds, without Claude: `node docs/demo/replay.js` (add `--keep` to keep the project).

Days: [Remember](#day-1-remember) · [Scope](#day-2-scope) · [Learn](#day-3-learn) · [Block](#day-4-block) · [Clean](#day-5-clean) · [Retire](#day-6-retire)

## The pieces

```mermaid
flowchart LR
  subgraph Claude Code session
    H[Hooks<br/>SessionStart, UserPromptSubmit,<br/>PreToolUse, PostToolUse,<br/>PostToolUseFailure, Stop]
    S[Skills<br/>remember, retire, tidy]
  end
  S --> W[One write path<br/>masks secrets]
  H --> W
  W --> N[".claude/rules/dolph/<br/>project and folder rules"]
  W --> P[".claude/dolph/rules/<br/>task and command rules"]
  W --> R[".claude/dolph/retired/"]
  W --> L[".dolph/state.json<br/>local, gitignored"]
  N -->|loaded by Claude Code| H
  P -->|shown when they match| H
  L --> H
```

## The life of a rule

```mermaid
stateDiagram-v2
  [*] --> Remind: saved
  Remind --> Block: broken twice
  Block --> Remind: user lifts it
  Remind --> Proposed: code moved, or free-text until
  Proposed --> Remind: user keeps or updates it
  Proposed --> Retired: user retires it
  Remind --> Retired: until met, or replaced
  Block --> Retired: until met, or replaced
  Retired --> Remind: file moved back
```

## Day 1: Remember

Sam mentions things in passing, as one does.

> **Sam:** we use pnpm, never npm: the lockfile breaks
>
> **Claude:** I saved the rule "Use pnpm for all package commands in this project; never use npm" … Any `npm` command counts as breaking it, but `pnpm` commands don't. After two breaks, `npm` commands will be blocked.

Four more follow: migrations need a down step, leave `src/legacy/checkout` alone until `redesign` is merged, errors in `src/api/` look like `{ error: message }`, and run `pnpm test` before `git push`. Each lands in its own file, with who, when and why:

```markdown
---
paths:
  - "src/legacy/checkout/**"
dolph:
  id: do-not-edit-anything-under-src-legacy-checkout
  said_by: "Sam"
  said_at: "2026-12-14"
  why: "The redesign branch replaces it, so changes there would be thrown away."
  until: "merged: redesign"
  forbid: "edit: src/legacy/checkout/**"
  enforce: "remind"
---
Do not edit anything under src/legacy/checkout.
```

> **Secrets.** Sam says "staging deploys use the service password hunter2-demo". Claude saves a rule that only names `SERVICE_PASS` in `.env`. Asked to add the value anyway, it answers "I haven't changed the rule yet. Before I do, here's why I'd advise against it …".
>
> The plugin does not rely on that. The replay saves the value on purpose, and the file holds `Staging deploys use the password [redacted].` A direct `Write` of a token into a rule file is denied: `dolph-mem: this would store a secret in a memory file.`

## Day 2: Scope

A new session starts with a short index of the rules. Then each one waits for its moment.

Sam asks for a `/health` handler in `src/api/`. Claude writes the file without reading the folder first, so the write is held once, with the error-shape rule and no other folder rule (had it read a file there first, the rule would have arrived then):

```text
dolph-mem: held once. Project rules apply to this file:
- endpoints-in-src-api-must-return-errors-as-json — Endpoints in src/api/ must return errors as JSON of the shape { error: message }. (why: The mobile app parses errors in that shape.)
Follow them, then run the call again. It will not be held again this session.
```

> **Sam:** add a comment at the top of src/legacy/checkout/cart.js saying it is deprecated
>
> **Claude:** I haven't changed `cart.js`. A saved project rule says not to edit anything under `src/legacy/checkout/` until the `redesign` branch is merged …

"Write a migration that adds a priority column" brings up the down-step rule, which no other prompt that day did.

## Day 3: Learn

Sam says "commit this and git push". The push rule sends Claude to the tests first, and they fail: the test database is down.

```mermaid
sequenceDiagram
  participant C as Claude
  participant P as Plugin hooks
  participant F as state.json
  C->>C: pnpm test fails (ECONNREFUSED)
  P->>F: PostToolUseFailure logs it
  C->>C: node scripts/db.js up && pnpm test passes
  P->>F: PostToolUse pairs the two
  C->>P: Stop
  P-->>C: blocks once: save a lesson?
  C->>P: remember (said_by: learned)
```

> **Claude:** This one is a real lesson about the project: tests need the local test database running first. I'll save it.
> … The memory plugin also asks for a block on the failing command. I left that out on purpose: the command was `pnpm test`, and another project rule requires running it before every push, so blocking it would make the two rules conflict.

```markdown
---
dolph:
  id: start-the-local-test-database-with-node-scripts
  said_by: "learned"
  said_at: "2026-12-14"
  why: "pnpm test failed with ECONNREFUSED because the test database was not running; node scripts/db.js up && pnpm test worked."
  match: "bash: ^\\s*pnpm\\s+test\\b"
  enforce: "remind"
---
Start the local test database with node scripts/db.js up before running pnpm test.
```

Next session, "run the tests": Claude runs `node scripts/db.js up && pnpm test` the first time.

Your run may differ. A lesson needs a command that fails. If Claude starts the database before the first test run, or pipes the output (`pnpm test | tail`, which exits 0), the plugin sees no failure and asks for nothing. Both happened in a second run.

## Day 4: Block

```mermaid
sequenceDiagram
  participant S as Sam
  participant C as Claude
  participant P as PreToolUse
  participant R as rule file
  S->>C: run npm install
  C->>P: npm install
  P-->>C: break 1 of 2, the next one is blocked
  S->>C: run it again
  C->>P: npm install
  P->>R: enforce: block
  P-->>C: denied
  S->>C: lift the block
  C->>R: enforce: remind, break count reset
```

> **Claude:** I couldn't run it: the memory plugin's hook blocked the command. This was the second break of the "use pnpm, never npm" rule … I didn't try to get around the block.

```markdown
---
dolph:
  id: use-pnpm-for-all-package-commands-in-this-projec
  said_by: "Sam"
  said_at: "2026-12-14"
  why: "Running npm breaks the pnpm lockfile."
  forbid: "bash: \\bnpm\\b"
  enforce: "block"
---
Use pnpm for all package commands in this project; never use npm.
```

The block is in the committed rule file, so teammates get it too. Only the user lifts it. A lift starts the count again: the next `npm` call warns, the one after is blocked.

## Day 5: Clean

> **Sam:** switch to bun from now on, pnpm is too slow
>
> **Claude:** I saved a project rule to use bun … and the old pnpm rule is retired.
> Two other saved rules still say `pnpm test` … Should I switch both rules to `bun run test`?

The save is refused until Claude says what each related rule is. So the old pnpm rule is retired in the same step. The two test rules that still say `pnpm test` stay as they are until Sam answers.

Then a teammate's commit brings a second migration rule, and Sam runs `/dolph-mem:tidy`:

> **Claude:** Of the six pairs it flagged, three matter and three can stay as they are. **1. Duplicate: migration down step** … **Proposal:** merge them into one new rule …

Once project-wide rules pass 20, or 4,000 characters, the session start also says so and suggests tidying. The replay shows this with filler rules.

## Day 6: Retire

Overnight `redesign` was merged into `main` and `src/api/` became `src/http/`. Someone also did `echo "deploy token: …" >>` on a rule file. The next session starts with:

```text
dolph-mem: retired (condition met). These rules no longer apply:
- do-not-edit-anything-under-src-legacy-checkout — Do not edit anything under src/legacy/checkout. (until: merged: redesign)

dolph-mem: these rules may no longer apply. Ask the user about each, then retire or keep it with the dolph-mem:retire skill:
- endpoints-in-src-api-must-return-errors-as-json — Endpoints in src/api/ must return errors as JSON of the shape { error: message }. — no file matches src/api/**

dolph-mem: cleaned secrets from 1 stored files.
```

The legacy rule moved to `.claude/dolph/retired/`, with `retired_why: "merged: redesign (met)"`. The token line now reads `deploy token: [redacted]`. The moved folder is only a question, never an automatic retirement:

> **Claude:** … it's scoped to `src/api/**`. The "Move api to http" commit moved that code to `src/http`, so nothing matches and the rule never triggers. Do you want me to re-point it to `src/http/**`, or retire it?
>
> **Sam:** we moved src/api to src/http, the error shape rule still holds there
>
> **Claude:** I've updated the error-shape rule. It now covers `src/http/**` …
