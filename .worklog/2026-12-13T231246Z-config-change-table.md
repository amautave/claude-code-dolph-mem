# Work log: add the change table to OpenSpec config

**Their words:**
> Update @openspec/config.yaml  to include more details regarding the proposed changes, inlcude info from "What it covers" and "Job" columns. Save the table so more details are saved for future work.

**What I did:**
- In `openspec/config.yaml` I replaced the one-line list of change names in `context` with the full table (#, change, what it covers, job), plus the dependency order (1 -> 2 -> 3 -> {4, 5, 6} -> 7 -> 8 -> 9).
- Aligned the table's columns and ran `openspec doctor`: the root is OK.

**Files changed:**
- `openspec/config.yaml`
- `.worklog/2026-12-13T231246Z-config-change-table.md` (this entry)

**Where it stands:** Done. Next step is to propose change 1 (`plugin-scaffold-and-store`).
