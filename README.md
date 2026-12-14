# dolph-mem

A Claude Code plugin that gives Claude a project memory: what was agreed and why, where it applies, when it stops applying, and what should never happen again. It is plain Markdown in your repo, and it never stores a secret.

## What it does

| Job | What you see |
|---|---|
| **Remember** what was agreed, and why | Say "we use pnpm, never npm: the lockfile breaks". Claude saves it with who said it, when and why. Later sessions have it. |
| **Retire** rules that stop applying | "Don't touch checkout until `redesign` is merged": once it is merged, the rule retires at the next session start. Rules that point at code that moved are raised with you. |
| **Scope** rules | A rule can belong to a folder, a task ("when writing migrations") or a command (`git push`). It shows up there and nowhere else. |
| **Learn** from failures | A command fails, something else works. Before finishing, Claude is asked to save that as a lesson, so the next session does it right first time. |
| Keep instructions **clean** | A new rule on the same topic as an old one must update it, replace it or be declared different. `/dolph-mem:tidy` finds duplicates and bloat. |
| **Block** a rule broken again | The first repeat gets a warning. The second turns the rule into a block: the command or edit is denied until you lift it. |

## See it work

[A week with dolph-mem](docs/story.md) follows one project for six days, with diagrams:

- [Day 1, Remember](docs/story.md#day-1-remember): rules said in passing are saved with who, when and why.
- [Day 2, Scope](docs/story.md#day-2-scope): each rule shows up only at its folder, task or command.
- [Day 3, Learn](docs/story.md#day-3-learn): a failing test run becomes a lesson for the next session.
- [Day 4, Block](docs/story.md#day-4-block): the second `npm install` is denied.
- [Day 5, Clean](docs/story.md#day-5-clean): a new choice replaces the old rule, and duplicates are merged.
- [Day 6, Retire](docs/story.md#day-6-retire): a merged branch retires its rule, and a slipped-in token is masked.

Replay it without Claude, in a temp folder: `node docs/demo/replay.js`.

## Install

Needs Node 18+ and git on `PATH`. No npm packages.

In Claude Code:

```
/plugin marketplace add amautave/claude-code-dolph-mem
/plugin install dolph-mem@dolph-mem
```

Or in one step:

```
/plugin install dolph-mem --marketplace amautave/claude-code-dolph-mem
```

Or from a clone:

```bash
claude --plugin-dir /full/path/to/claude-code-dolph-mem/solution
./try-plugin ~/some-project   # the same, with none of your own setup
```

## What it writes, and where

Everything stays inside your project.

| Path | What it holds | Git | Read by |
|---|---|---|---|
| `.claude/rules/dolph/<id>.md` | Project-wide and folder rules | committed | Claude Code itself |
| `.claude/dolph/rules/<id>.md` | Task and command rules | committed | the plugin, when they match |
| `.claude/dolph/retired/<id>.md` | Retired rules, with when and why | committed | nothing |
| `.dolph/state.json` | Failed commands and their fixes, break counts, kept proposals, rules already shown | ignored (`.dolph/.gitignore` holds `*`) | the plugin |

The plugin never writes your `CLAUDE.md`. When a new rule repeats or contradicts a line there, Claude is told to fix that line with a normal edit, which you approve.

To remove all memory, delete `.claude/rules/dolph/`, `.claude/dolph/` and `.dolph/`. To bring back a retired rule, move its file back.

## A rule file

`.claude/rules/dolph/don-t-edit-the-legacy-checkout.md`:

```markdown
---
paths:
  - "src/legacy/checkout/**"
dolph:
  id: don-t-edit-the-legacy-checkout
  said_by: "Sam"
  said_at: "2026-03-02"
  why: "The redesign replaces it"
  until: "merged: redesign"
  forbid: "edit: src/legacy/checkout/**"
  enforce: "remind"
---
Don't edit the legacy checkout.
```

| Field | Meaning |
|---|---|
| `paths` | Folder scope, in Claude Code's own format. |
| `match` | `prompt: <regex>` for a task, `bash: <regex>` for a command. Not with `paths`. |
| `until` | `date: YYYY-MM-DD`, `merged: <branch>`, `gone: <glob>`, `exists: <glob>`, or free text. The first four retire the rule by themselves when met; free text is raised with you. |
| `forbid` | The action that breaks the rule: `bash: <regex>` or `edit: <glob>`. |
| `enforce` | `remind`, or `block` after two breaks. |

A rule with neither `paths` nor `match` applies to the whole project. `merged:` sees merge commits, and fast-forwards of a branch committed to in this clone; a squash or rebase merge is only raised with you once the branch is deleted.

## Skills

Claude uses them by itself; you can also run them.

| Skill | Use |
|---|---|
| `/dolph-mem:remember` | Save or update a rule, record a break, lift a block. |
| `/dolph-mem:retire` | Retire a rule, or keep one that was proposed. |
| `/dolph-mem:tidy` | Report related, over-long and too many rules, then fix what you approve. |

The plugin approves these three skills and their own commands, so they run without a permission prompt. It approves nothing else.

## Privacy

**Secrets.** Every write goes through one path that masks, as `[redacted]`:

- every value of 6 characters or more in your `.env` and `.env.*` files (project root and three folders down; `.example`, `.sample` and `.template` files are not read);
- known token shapes (OpenAI, Anthropic, Stripe, GitHub, GitLab, npm, AWS, Google, Slack, Hugging Face, SendGrid, DigitalOcean, Shopify, Twilio, JWT) and private key blocks;
- `Bearer` and `Basic` authorization headers, passwords in URLs, and `NAME=value` where the name contains `KEY`, `TOKEN`, `SECRET`, `PASSWORD`, `PASSWD` or `CREDENTIAL`.

Beyond that:

- An `Edit` or `Write` that would put a secret in a memory file is denied.
- Stored files are checked again at session start and at the end of each reply, so a secret added some other way (`echo >>`) is masked then.
- Text the hooks send to Claude is masked too.

**Network.** None of its own. The plugin runs your local `git`, and your `claude` only if you turn on model assist.

**Model calls.** None by default: Claude writes memories during your session.

**Model assist (optional).** Off by default. To turn it on, set `DOLPH_MODEL` to `1`, for example in the project's `.claude/settings.json`:

```json
{ "env": { "DOLPH_MODEL": "1" } }
```

The plugin then calls a model through your own `claude`, with your login, using Claude Haiku (`--model haiku`):

| When | What is sent | What the answer does |
|---|---|---|
| A message matches no `match: prompt:` pattern and a task rule has not been shown yet | Your message; the id, text and pattern of each such rule | Adds the rules it picks |
| A reply ends with new failure and fix pairs | Up to 5 pairs: failed command, error line, command that worked | Offers only the pairs it picks |

The text is masked like everything else. The call has no tools, saves no session, skips your hooks, plugins and MCP servers (hooks set by an administrator still run), and is given up after 10 seconds, leaving the plugin as if it were off. It adds about 2 seconds to such a message and counts against your Claude usage.

## How it works

| Hook | What it does |
|---|---|
| `SessionStart` | Masks secrets in stored files, retires met rules, lists what to ask you about, shows an index of rules. |
| `UserPromptSubmit` | Shows task rules that match; with model assist on, also those the model judges fit when no pattern matches. Nudges Claude when a message sounds like a decision or a repeat offence. |
| `PreToolUse` | Shows folder and command rules; denies blocked actions. The first time a rule applies to a change or a command, the call is held once so Claude reads the rule first. |
| `PostToolUseFailure` | Logs a failed Bash command. |
| `PostToolUse` | Pairs a later success with that failure; logs a failure hidden by `\| tail`, `\| head` or `\| tee`. |
| `SubagentStart` | Gives a subagent the task rules that its task matches. |
| `Stop` | Masks secrets in stored files; asks once for a lesson from a new failure and fix, or for a command that failed 3 times. With model assist on, offers only the fix pairs the model says show how the project works. |

Each hook is `node scripts/hook.js <event>` with a 10 second timeout (`UserPromptSubmit` 15, `Stop` 30, for model assist). A hook that hits an error stays silent and lets the session go on.

## Tests

```bash
node --test solution/tests/*.test.js
```

## Limits

- Rule text is at most 400 characters. Past 20 project-wide rules or 4,000 characters of them, it suggests tidying.
- The failure log keeps the last 50 commands. Only `Bash` failures are learned from. Behind `| tail`, `| head` or `| tee` a failure is seen only if the output holds `ELIFECYCLE`, `npm error`, `npm ERR!`, `command not found` or a Python traceback; other pipes hide it.
- Matching is by glob and regex, plus the model for task rules and lessons when model assist is on. A blocked command can be reached another way, for example from inside a script.
- Secret masking knows `.env` values and known shapes. A secret of an unknown shape that is in no `.env` file is not recognized, nor is an encoded one.
- A subagent gets task (`match: prompt:`) rules through two hooks that share no id: two subagents of one type started together can swap rules.
- "Same topic" means a shared word; Claude judges from there. Lines in `CLAUDE.md` are compared the same way.

## Beyond the six jobs

- A lesson from a failure carries its own block when something else replaced the command, so it becomes an instruction and then a check. A command that still works after a missing step only gets a reminder.
- Telling Claude "you did that again" counts as a break, not only what the hooks see.
- Stored files are re-checked for secrets, and direct edits of memory files are guarded.
- `/dolph-mem:tidy` reviews the whole rule set.

## License

MIT, see [LICENSE](LICENSE).
