# Apply opt-in-model-assist

**Their words:**

> /clear

> /openspec-apply-change opt-in-model-assist

**What I did:**

- I ran the spike: a project hook under `./try-plugin` started a child `claude`. Median 2.0 s, go. I wrote it up in `apply-notes.md`.
- I added `lib/model.js`, used it for task-rule relevance and for lesson filtering, raised two hook timeouts, added tests and the README section.
- I ran the tests (180 pass), `claude plugin validate`, `./check` (no FAIL, 2 WARN, `PASS no secrets`), and a real run under `./try-plugin` with model assist on and off.
- My spike script ran `rm -rf` on a throwaway folder name in the shared folder before looking. Transcript dates suggest an earlier session had used that name, so I likely removed its leftover. I removed the folders I made afterwards.
- No helper agents.

**Files changed:**

- `solution/scripts/lib/model.js` (new), `solution/scripts/lib/failures.js`, `solution/scripts/hook.js`, `solution/hooks/hooks.json`
- `solution/tests/model.test.js` (new), `solution/tests/guards.test.js`
- `README.md`
- `openspec/changes/opt-in-model-assist/apply-notes.md` (new), `tasks.md`

**Where it stands:** done, 8/8 tasks. Not committed, not archived.
