# Design

## Context

See proposal.md - Why. Current state that shapes the approach:

- `prompt:` rules are matched by regex at UserPromptSubmit and, after `sharper-recall-and-learning`, at PreToolUse on `Agent`.
- The Stop hook offers up to 5 fixed failure pairs and marks them `offered` before it blocks.
- `prompt` and `agent` hook types can only allow or block, so they cannot add rules to context.
- `guards.test.js` allows one child process, `git`.

## Goals / Non-Goals

**Goals:** add model judgement where regex falls short; keep default behavior free of model calls; fail open on every model error.

**Non-Goals:** judging folder or `bash:` rules; letting a model write rules.

## Decisions

1. **Spike first**: run `claude -p` from a hook under `./try-plugin`. Stop rule: if it cannot log in, recurses, leaves a transcript or misses the time target, drop the change and document the limit.
2. **Model call = one helper, `lib/model.js`**: `claude -p --model haiku`, prompt on stdin, no tools, `DOLPH_CHILD=1` (hook.js exits at once when set), 10 s limit, JSON answer filtered to the ids sent. Exact flags come from the spike. The child skips the user's other settings, plugins and MCP servers where a flag allows it: `DOLPH_CHILD` only silences this plugin's hooks.
3. **Opt-in by `DOLPH_MODEL=1`**, which a project can set in the `env` of `.claude/settings.json` (the spike checks it reaches hook processes). Off by default: it adds seconds and cost to a prompt, and the project prefers in-session judgement. Alternative: on by default. Rejected.
4. **Relevance runs only when no regex matched and an unshown task rule exists.** That is most prompts, so latency matters. UserPromptSubmit timeout goes to 15 s. Alternative: judge every prompt. Rejected: adds a call even when regex already answered.
5. **Lesson filtering at Stop.** It runs only when pairs are pending, so its cost is small. Pending pairs are marked `offered` whether the model keeps them or not. The Stop hook timeout goes to 30 s.

### What this change writes, where, and how secrets stay out

- No new file. The model helper writes nothing.
- It receives redacted prompt, rule and failure text, and runs without session persistence, so no transcript copy is left on disk (checked in the spike).

## Risks / Trade-offs

- [`claude -p` cannot authenticate or is slow under `./try-plugin`] → spike; fail open; off by default.
- [A model call inside a hook recurses] → child env guard, tested.
- [Each unmatched prompt waits for the model] → 5 s target in the spike, 10 s limit, off by default.
- [The child loads the user's other hooks or plugins] → spike picks flags that skip them; documented if none exist.

## Migration Plan

No state change. Rollback is reverting the commit.
