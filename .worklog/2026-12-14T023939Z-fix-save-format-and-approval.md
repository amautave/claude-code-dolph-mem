**Their words:**
- For the fails apply the proposed fixes: Use plain-line input format and the PreToolUse hook that auto-approves only the plugin's own remember skill and save command
- For the fails apply the proposed fixes: Use plain-line input format and the PreToolUse hook that auto-approves only the plugin's own remember skill and save command

(They interrupted the first one and sent it again.)

**What I did:** I updated the capture-decisions proposal, spec, design and tasks, then changed the code. The save script now reads plain `field: value` lines instead of JSON. A new `lib/approve.js`, wired to PreToolUse, approves only the `dolph-mem:remember` skill and its exact save command. I removed `allowed-tools: Bash(node:*)` from the skill and told it never to use temp files. 50 tests pass. In real `claude -p` runs on a throwaway project, a plain prompt and a typed command each saved a rule with no permission denial, and a new session listed both. I did not try an interactive session. I deleted the throwaway projects. `./check` fails only on the README. I noticed that `CLAUDE_PROJECT_DIR` is not set in my Bash tool, so a save run from a subfolder would go to that subfolder; I did not change that.

**Files changed:**
- solution/scripts/remember.js, hook.js, lib/approve.js
- solution/skills/remember/SKILL.md
- solution/tests/approve.test.js, remember.test.js, hook.test.js
- openspec/changes/capture-decisions/proposal.md, design.md, tasks.md, specs/decision-capture/spec.md

**Where it stands:** Done: all 9 tasks ticked. Nothing is committed. The subfolder issue is open for them to decide.
