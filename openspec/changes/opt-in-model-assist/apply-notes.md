# Apply notes

## 1.1 Spike (2026-12-14, Claude Code 2.1.346, macOS): go

A project `UserPromptSubmit` hook run under `./try-plugin` started the child.

- Flags: `-p --model haiku --tools "" --no-session-persistence --safe-mode --strict-mcp-config`, prompt on stdin. `--disable-slash-commands` added afterwards: the spike's child still listed built-in skills.
- Login: works with the user's normal login, exit 0 on all calls. `--bare` was not used: it never reads OAuth or the keychain.
- Recursion: the project hook did not run in the child (`--safe-mode`). `DOLPH_CHILD=1` stays as a second guard.
- Transcript: none written.
- Other plugins and MCP servers: skipped (`mcp_servers: []`, `tools: []`, only built-in plugins). Managed (admin) hooks still apply.
- `DOLPH_MODEL` set in `.claude/settings.json` `env` reached the hook.
- Time of 5 calls: 2234, 1938, 2000, 1849, 2665 ms. Median 2.0 s (go: under 5 s). `MAX_THINKING_TOKENS=0` made no difference (median 2.1 s), so it is not set.

## 1.2

Not applicable: the spike said go, so the change stays.
