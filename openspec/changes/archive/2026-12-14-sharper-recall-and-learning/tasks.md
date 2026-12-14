# Tasks

## 1. Spikes

- [x] 1.1 Under `./try-plugin`, capture the PostToolUse input of a failing piped command (`pnpm test 2>&1 | tail -5`) and confirm the markers of design.md decision 2 appear in `tool_response`; verify by recording the payload shape and go/no-go in `apply-notes.md`
- [x] 1.2 Under `./try-plugin`, make Claude start one and then two parallel subagents; verify and record in `apply-notes.md` the tool name, `tool_input` fields, the order of PreToolUse and SubagentStart, `agent_type`, and that SubagentStart context reaches the subagent
- [x] 1.3 For each spike that says no-go, drop its requirement and tasks with the update-change workflow; verify `openspec validate sharper-recall-and-learning` passes

## 2. Failure learning

- [x] 2.1 Treat commands whose every part only looks, git reads included, as looking, for logging and fixing; verify tests for the read chain and the git-read cases pass
- [x] 2.2 Ask for no `forbid` when the fix reruns the failed command, and say so in the `remember` skill; verify tests for `db up && pnpm test`, the same pair piped into `tail`, and `npm test` against `pnpm test`
- [x] 2.3 Offer a command that failed 3 times with no success; verify tests for the third failure, the reset on success and no second offer before 3 new failures
- [x] 2.4 Log failures hidden by a pipe and cut pipe tails and `2>&1` from stored commands; verify tests for the piped test run, `cat log | tail` and `0 errors`

## 3. Subagents

- [x] 3.1 Register SubagentStart and add the two-step task rules; verify tests for a matching task, an unrelated task, two queued launches, a failed launch, a launch without `subagent_type`, and that the `Agent` call gets no decision
- [x] 3.2 Under `./try-plugin`, verify a folder rule and a task rule each reach a real subagent; record the result in `apply-notes.md`

## 4. CLAUDE.md block

- [x] 4.1 Delete `lib/claudemd.js`, its sweep step and its tests, take `CLAUDE.md` off the write allow-list and keep it in the edit guard; verify tests show a write to `CLAUDE.md` is refused, a secret `Write` to it is still denied, and a session leaves it byte-identical
- [x] 4.2 Remove the block from the context in `openspec/config.yaml` and from `README.md`; verify `grep -rn 'dolph:start' README.md openspec/config.yaml solution` finds nothing

## 5. Verification

- [x] 5.1 Run `node --test solution/tests/*.test.js`, `claude plugin validate solution` and `./check`; verify no failure and `PASS no secrets`
- [x] 5.2 On a separate project under `./try-plugin`, verify a piped failing test yields a lesson with no `forbid` and a delegated task gets its rule
- [x] 5.3 Update `docs/story.md`, `docs/demo/replay.js` and the README limits for the new behavior; verify the replay exits 0 and the story snapshots match it

## Workflow follow-up

- Archive this change after 5.3, then apply `opt-in-model-assist`.
