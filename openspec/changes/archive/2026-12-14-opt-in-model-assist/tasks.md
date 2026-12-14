# Tasks

## 1. Spike

- [x] 1.1 Run `claude -p --model haiku` from a hook under `./try-plugin` with tools off and no session persistence; verify and record in `apply-notes.md` the flags, that login works, that hooks do not recurse, no transcript file, whether other plugins and MCP servers can be skipped, that `DOLPH_MODEL` set in `.claude/settings.json` `env` reaches the hook, and the median time of 5 calls (go if under 5 s)
- [x] 1.2 If the spike says no-go, drop the change and record the limit in the README; verify `openspec validate opt-in-model-assist` passes or the change is removed (spike said go: nothing to drop)

## 2. Model assist

- [x] 2.1 Add `lib/model.js` with the opt-in, 10 s limit, child guard and id filtering, and update `guards.test.js`; verify tests with a fake `claude` on `PATH` for off by default, timeout, bad answer, redaction and no recursion
- [x] 2.2 Use it for task-rule relevance, raising the UserPromptSubmit timeout to 15 s; verify tests for an added rule and a regex match left untouched
- [x] 2.3 Use it for lesson filtering, raising the Stop timeout to 30 s; verify tests for a rejected typo pair marked offered and a model failure keeping all pairs
- [x] 2.4 Document model assist in the README privacy section; verify it says off by default, how to turn it on, what is sent, when and which model

## 3. Verification

- [x] 3.1 Run `node --test solution/tests/*.test.js`, `claude plugin validate solution` and `./check`; verify no failure and `PASS no secrets`
- [x] 3.2 On a separate project under `./try-plugin`, verify with `DOLPH_MODEL=1` that a differently worded prompt gets the rule; then verify without it that no model process runs

## Workflow follow-up

- Before applying: archive `sharper-recall-and-learning` and commit.
- Archive this change after 3.2.
