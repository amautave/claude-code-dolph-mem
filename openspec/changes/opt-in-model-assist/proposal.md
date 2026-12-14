# Proposal

## Why

Plain matching misses in two places. A task rule whose `prompt:` regex does not match the user's words is never shown. Failure pairs that are not lessons (typos, unrelated commands that share a word) still reach Claude at Stop. A model's judgement can close both gaps. It is split from `sharper-recall-and-learning` because it carries the most risk: a child `claude` process inside a hook, added latency and cost, and an exception to the no-network rule.

## What Changes

- Optional model assist, **off by default**, through the user's own `claude`. It does two things:
  - judges which task rules apply when no regex matches
  - drops failure pairs that are not lessons
- The no-network rule names this opt-in call as its one exception.

Out of scope:
- A model call that saves, edits or retires a rule by itself.
- Judging folder or `bash:` rules with a model.

## Capabilities

### New Capabilities
- `model-assist`: optional model judgement for rule relevance and lesson filtering: opt-in, fail-open, explained.

### Modified Capabilities
- `hook-runtime`: the no-network rule names the one opt-in exception.

## Impact

- `solution/scripts` (`hook.js`, `lib/recall.js`, `lib/failures.js`, new `lib/model.js`), `solution/hooks/hooks.json` timeouts, `solution/tests` (`guards.test.js` included).
- `README.md` privacy section.
- Constraints touched: no hidden network or model call (opt-in, documented), never persist a secret.
- Depends on `sharper-recall-and-learning` being archived and committed first.
