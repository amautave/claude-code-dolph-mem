# Apply notes

Spikes run on Claude Code 2.1.346 with `./try-plugin` on a throwaway project, headless, model Haiku, with project hooks that dumped each hook's input.

## 1.1 Failing piped command: GO

`pnpm test 2>&1 | tail -5` fired PreToolUse and PostToolUse, not PostToolUseFailure.

`tool_response` fields: `stdout`, `stderr`, `interrupted`, `isImage`, `noOutputExpected`. No exit code.

`stdout` held ` ELIFECYCLE  Test failed. See above for more details.`; `stderr` was empty.

## 1.2 Subagent hooks: GO

- Tool name `Agent`. `tool_input`: `description`, `prompt`, `subagent_type`, and `run_in_background` when set.
- PreToolUse on `Agent` came before the matching SubagentStart, for one and for two parallel launches.
- With background agents the order was not fixed beyond that: PostToolUse on `Agent` came before SubagentStart once and after it once.
- SubagentStart input has `agent_id` and `agent_type` (`general-purpose`), no task and no `tool_use_id`.
- `additionalContext` from SubagentStart reached each subagent: each reported its own codeword.

Not observed: a launch without `subagent_type`, and a denied or failed `Agent` call.

## 1.3

Both spikes are go, so no requirement is dropped.

## 3.2 Rules reach a real subagent: PASS

One `general-purpose` subagent with the task "Plan the orders migration. First read src/cart.js ...", model Sonnet. It reported the `prompt: migrat` rule's codeword as present before the read, and the `src/**` rule's codeword as arriving with the read. `state.json` marked both seen for that agent and left no queued launch.

## 5.2 Piped failing test on a separate project: PASS

Model Sonnet. `pnpm test 2>&1 | tail -20` failed, `node db.js up && pnpm test 2>&1 | tail -20` worked. The log held `pnpm test` with the `ELIFECYCLE` line, the fix `node db.js up && pnpm test`, and the saved lesson had `match: bash:` and no `forbid`. The delegated task getting its rule is the run under 3.2.
