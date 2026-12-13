# Design

## Context

`solution/` holds only `.claude-plugin/plugin.json`. Node v22 is installed locally; the judges' machine runs Claude Code, so Node is present. No npm dependencies (project constraint). The plugin is loaded with `--plugin-dir <abs path>/solution` and `--setting-sources project,local`, so nothing from the builder's setup may be relied on. See proposal.md for why.

## Goals / Non-Goals

**Goals:**
- A layout later changes extend by adding a module and a few lines in a hook entry script, not by restructuring.
- One write function that every persisted byte passes through, with redaction and a path allowlist.
- Hooks that are wired and provably harmless.

**Non-Goals:**
- Any memory behavior (capture, inject, retire, block). Hooks exit silently in this change.
- A general YAML parser. We parse only the frontmatter shape we write.

## Decisions

### Layout

```
solution/
  .claude-plugin/plugin.json
  hooks/hooks.json                 # 5 events -> node "${CLAUDE_PLUGIN_ROOT}/scripts/hook.js" <event>
  scripts/
    hook.js                        # entry: read stdin JSON, dispatch by event, fail open
    lib/project.js                 # project root resolution
    lib/write.js                   # the single write path (allowlist + redact + atomic write)
    lib/redact.js                  # pattern + .env value masking
    lib/rules.js                   # rule file format: serialize / parse / list / save / remove
    lib/claudemd.js                # dolph block in CLAUDE.md
    lib/state.js                   # .dolph/state.json read/write
  tests/*.test.js                  # node --test solution/tests
```

One entry script with an event argument instead of five scripts: one place for stdin parsing and the fail-open `try/catch`. Alternative (one file per event) duplicates that wrapper five times.

CommonJS, no build step: `node` runs the files as shipped. ESM would also work but gains nothing here.

### What is written, where

| Store | Path | Writer |
|---|---|---|
| Rule | `<project>/.claude/rules/dolph/<id>.md` | `rules.save` |
| Project-wide lines | `<project>/CLAUDE.md`, between `<!-- dolph:start -->` / `<!-- dolph:end -->` | `claudemd.writeBlock` |
| State | `<project>/.dolph/state.json` | `state.write` |
| Git ignore | `<project>/.dolph/.gitignore` = `*` | `state.write` (first time) |

All four go through `write.safeWrite(projectRoot, relPath, text)` (and `write.safeRemove` for rule deletion). In this change nothing calls them from a hook; tests call them on temp dirs.

### Single write path

`safeWrite`:
1. Resolve target with `path.resolve`, then `fs.realpathSync` on the nearest existing parent; require it to be inside `<root>/.claude/rules/dolph/`, `<root>/.dolph/`, or equal to `<root>/CLAUDE.md`. Otherwise throw.
2. Refuse if redacting the relative path would change it. `content = wrap(redact(text, root))`. If redaction throws, throw (no write). `wrap` is only used by `claudemd.writeBlock`, to splice the redacted block into the user's `CLAUDE.md` without redacting their own text.

`rules.save` and `state.write` also redact each string before serialising, so quoting and escaping cannot hide a value, and ids are derived from redacted text.
3. `mkdir -p` the parent, write to `<target>.tmp-<pid>`, `rename` over the target (atomic, no half-written rule file).

A test greps `scripts/` for `writeFileSync|writeFile|appendFile|createWriteStream|renameSync` and asserts the only hits are in `lib/write.js`. This keeps the "single path" claim true as later changes land.

### Redaction

`redact(text, root)` applies, in order:
1. `.env` values: read `<root>/.env` and `<root>/.env.*` (skip `.example`, `.sample`, `.template`, and directories such as a `.env` virtualenv), parse `KEY=VALUE` lines (strip `export `, quotes, comments), collect values of length ≥ 6, replace each literal occurrence (longest first) with `[redacted]`. Values are held in memory only, re-read on every call (cheap; files are small). A read error throws.
2. Token shapes: the same regex set `./check` uses (sk-, gh*_, github_pat_, npm_, AKIA, xox*, PEM blocks, Stripe, Google, JWT, a user and password inside a URL, Bearer). URL credentials are replaced, scheme and host kept.
3. Secret-named assignments: `/\b([A-Z0-9_]*(KEY|TOKEN|SECRET|PASSWORD|PASSWD|CREDENTIAL)[A-Z0-9_]*)\s*([=:])\s*("[^"]*"|'[^']*'|\S+)/gi` → name + sep + `[redacted]`.

Only `.env*` in the project root for now; nested `.env` files and a sweep of already-stored files come in secret-guard-hardening (8). Alternative considered: entropy-based detection; rejected for now (false positives on hashes and ids in rules), revisit in 8.

### Rule file format

```markdown
---
paths:
  - "src/legacy/**"
dolph:
  id: no-edit-legacy-checkout
  said_by: user
  said_at: 2026-12-13
  why: "Checkout page is being redesigned on branch redesign-checkout"
  until: "branch redesign-checkout merged"
  enforce: remind
---
Do not edit files under src/legacy/checkout until the redesign is merged.
```

Serializer writes every `dolph` value except `id`, and every path, as a JSON string (valid YAML), so the tiny parser only needs: top-level keys, a `- item` list under `paths`, and one level of `key: value` under `dolph`. `match` (used by 3 and 7) is a scalar string for now; its shape is decided in scoped-recall (3).

Ids: slug of the rule text's first words (lowercase, `[a-z0-9-]`, max 48 chars); on clash append `-2`, `-3`, ….

**Verified (task 1.3, Claude Code 2.1.346):** under `./try-plugin`, a rule file with the extra `dolph:` key loads; without `paths:` it is in context from the start, with `paths:` only after Claude reads a matching file. No fallback needed. Claude Code does not load `CLAUDE.md` or rules from inside a session scratchpad folder, so try the plugin on a project elsewhere.

### CLAUDE.md block

Find the markers with `indexOf`; if both exist, replace the slice between them; if none, append `\n<!-- dolph:start -->\n…\n<!-- dolph:end -->\n`; if only one exists, treat the file as unmanaged and throw (do not guess and clobber user text). Empty line list writes an empty block, not removal.

### Hook entry

`hook.js <Event>`: read all stdin, `JSON.parse` in `try`; on any error or no handler, `process.exit(0)` with no stdout. Handlers are a map `{ SessionStart: () => {} , ... }` empty in this change. Debug output only to stderr and only when `DOLPH_DEBUG=1`.

`hooks.json` uses no matcher for PreToolUse/PostToolUse (all tools) and a short timeout (10 s) on every hook.

### Tests

`node --test solution/tests/*.test.js` (built-in runner, no deps; Node 22 does not take a bare folder). Each test creates a temp project dir with `fs.mkdtempSync`. Covers every scenario in the three specs that can run without Claude; the "loads natively" and "hooks fire" scenarios are checked by hand with `./try-plugin`.

## Risks / Trade-offs

- [Redaction misses a secret shape] → base set now, sweep and wider set in change 8; the single write path means one place to extend.
- [Over-redaction mangles a rule] → acceptable: losing a word beats storing a secret. Short `.env` values (< 6 chars) are skipped to limit damage.
- [`.env` value appears in normal text, e.g. a value `localhost`] → it gets masked; acceptable for the same reason.
- [Hook latency on every tool call] → scripts load only `fs`/`path`; no work in this change. Later changes keep PreToolUse cheap.
- [Node missing on the judge's machine: the native Claude Code installer does not need Node] → hooks fail open, so the session still works; README (change 9) states Node ≥ 18 as a requirement.
