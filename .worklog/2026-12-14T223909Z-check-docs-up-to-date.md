# Check docs up to date

**Their words:**

> /model haiku

> is the documentation up to date with the latest changes?

**What I did:**

- I checked the README, the plugin manifest, the marketplace entry, `docs/story.md`, `CLAUDE.md`, the skills and the hook timeouts against the model-assist change.
- Three README spots were stale: the `UserPromptSubmit` and `Stop` rows of "How it works", and the matching line in Limits. I updated them. The rest already matched.
- The main `openspec/specs/hook-runtime/spec.md` still says "no network calls" with no exception. That is expected until the change is archived, which applies the delta.
- No helper agents.

**Files changed:**

- `README.md`
- `.worklog/<this entry>`

**Where it stands:** done. Not committed. The main spec gets synced when `opt-in-model-assist` is archived.
