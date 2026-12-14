**Their words:**

is the comparisson to find an existing rule with same or similar description a deterministic validation? if so, let's evaluate calling a small model to find similar rules. Analyze before updating artifacts.

**What I did:**

- I confirmed that the planned similarity check is deterministic: word overlap with a stop list and a fixed threshold.
- I compared three options: keep it deterministic, let the Claude in the session judge candidates from a loose word filter, or call a small model (Haiku) from the save command. I covered auth under ./try-plugin, the plugin's hooks firing inside a child `claude -p` call, speed, the no-network and redaction constraints, and testing.
- I recommended the in-session option and asked which to take. I did not change any artifact, as they asked.

**Files changed:** none

**Where it stands:** Waiting for them to pick an option before I update the instruction-hygiene artifacts.
