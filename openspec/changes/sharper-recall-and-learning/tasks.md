# Tasks

## 1. Spikes

- [ ] 1.1 Under `./try-plugin`, capture the PostToolUse input of a failing piped command (`pnpm test 2>&1 | tail -5`) and confirm the markers of design.md decision 2 appear in `tool_response`; verify by recording the payload shape and go/no-go in `apply-notes.md`
- [ ] 1.2 Under `./try-plugin`, make Claude start one and then two parallel subagents; verify and record in `apply-notes.md` the tool name, `tool_input` fields, the order of PreToolUse and SubagentStart, `agent_type`, and that SubagentStart context reaches the subagent
- [ ] 1.3 Run `claude -p --model haiku` from a hook under `./try-plugin` with tools off and no session persistence; verify and record flags, login works, hooks do not recurse, no transcript file, median time of 5 calls (go if under 8 s)
- [ ] 1.4 For each spike that says no-go, drop its requirement and tasks with the update-change workflow; verify `openspec validate sharper-recall-and-learning` passes

## 2. Failure learning

- [ ] 2.1 Treat commands whose every part only reads as looking, git reads included, for logging and fixing; verify tests for the read chain and the git-read cases pass
- [ ] 2.2 Ask for no `forbid` when the fix reruns the failed command, and say so in the `remember` skill; verify tests for `db up && pnpm test` and for `npm test` against `pnpm test`
- [ ] 2.3 Offer a command that failed 3 times with no success; verify tests for the third failure, the reset on success and offered-once
- [ ] 2.4 Log failures hidden by a pipe; verify tests for the piped test run, `cat log | tail` and `0 errors`

## 3. Subagents

- [ ] 3.1 Register SubagentStart and add the two-step task rules; verify tests for a matching task, an unrelated task, two queued launches, and that the `Agent` call gets no decision
- [ ] 3.2 Under `./try-plugin`, verify a folder rule and a task rule each reach a real subagent; record the result in `apply-notes.md`

## 4. CLAUDE.md block

- [ ] 4.1 Delete `lib/claudemd.js`, its sweep step and its tests, take `CLAUDE.md` off the write allow-list and keep it in the edit guard; verify tests show a write to `CLAUDE.md` is refused, a secret `Write` to it is still denied, and a session leaves it byte-identical
- [ ] 4.2 Remove the block from the context in `openspec/config.yaml` and from `README.md`; verify `grep -rn 'dolph:start' README.md openspec/config.yaml solution` finds nothing

## 5. Model assist

- [ ] 5.1 Add `lib/model.js` with the opt-in, time limit, child guard and id filtering, and update `guards.test.js`; verify tests with a fake `claude` on `PATH` for off by default, timeout, bad answer, redaction and no recursion
- [ ] 5.2 Use it for task-rule relevance and for lesson filtering, raising those two hook timeouts; verify tests for added rule, regex match untouched, rejected typo pair and failure keeping all pairs
- [ ] 5.3 Document model assist in the README privacy section; verify it says off by default, how to turn on, what is sent, when and which model

## 6. Verification

- [ ] 6.1 Run `node --test solution/tests/*.test.js`, `claude plugin validate solution` and `./check`; verify no failure and `PASS no secrets`
- [ ] 6.2 On a separate project under `./try-plugin`, verify a piped failing test yields a lesson with no `forbid`, a delegated task gets its rule, and with `DOLPH_MODEL=1` a differently worded prompt gets the rule; then without it that no model process runs
- [ ] 6.3 Update `docs/story.md`, `docs/demo/replay.js` and the README limits for the new behavior; verify the replay exits 0 and the story snapshots match it

## Workflow follow-up

- Before applying: archive `docs-and-packaging` and commit.
- Archive this change after 6.3.
