# Lesson scenarios explained

**Their words:**

Provide a list of valid scenarios that would be stored as learned lessons, and how they would look like when saved. Also provide a list of scenarios that are skipped. The idea is to understand better the details of the considered scenarios.

**What I did:**

- I listed, from the learn-from-failures design, the failure/fix cases that would be saved as lessons, with an example rule file for each in the format `rules.save` writes.
- I listed the cases that are skipped, grouped by where they stop: not logged, never paired, paired but skipped by Claude, not offered, and out of scope.
- I found two gaps while doing this: a command held once by the plugin's own PreToolUse rule could be logged as a failure, and a flaky command that passes on a plain retry gets paired. I pointed them out and did not change the plan.

**Files changed:**

none

**Where it stands:**

Answered. Waiting for them to decide whether to add the two gaps to the plan.
