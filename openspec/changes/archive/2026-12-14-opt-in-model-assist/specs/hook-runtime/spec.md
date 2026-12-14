# Spec Delta

## MODIFIED Requirements

### Requirement: No network
Hook handlers and plugin scripts SHALL make no network calls of their own. The only exception is the opt-in model call of `model-assist`, made through the user's Claude Code.

#### Scenario: No network modules
- **WHEN** the plugin's scripts are searched for `http`, `https`, `net`, `dgram` or `fetch(` usage
- **THEN** none is found (enforced by a test)

#### Scenario: Only two programs
- **WHEN** the plugin's scripts are searched for started programs
- **THEN** only `git` and the model call's `claude` are found (enforced by a test)
