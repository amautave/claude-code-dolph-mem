## Their words

write the three edits, and fix the length check too

## What I did

- I added the live-test notes back under Risks in `design.md` and noted the check order in its save flow.
- I added the two save-command requirements to the `decision-capture` delta spec and made its "when to ask" sentence match the skill.
- I made `remember.js` check the text length before the related-rule check, with a test, and added a matching scenario to the `instruction-hygiene` spec.
- No helper agents. I did not rerun the live tests.

## Files changed

- openspec/changes/instruction-hygiene/design.md
- openspec/changes/instruction-hygiene/specs/decision-capture/spec.md
- openspec/changes/instruction-hygiene/specs/instruction-hygiene/spec.md
- solution/scripts/remember.js
- solution/tests/remember.test.js

## Where it stands

Done: 124/124 tests pass and the change validates. Not committed, not archived. Waiting for their review.
