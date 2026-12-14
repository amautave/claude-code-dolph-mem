# model-assist Specification

## Purpose

Lets a project opt in to a model's judgement where plain matching falls short, without making a hidden call or weakening what the plugin does when the model is unavailable.

## Requirements

### Requirement: Off unless opted in
The plugin SHALL make a model call only when `DOLPH_MODEL=1` is set in the hook's environment. Without it, every hook SHALL behave as it does without this capability.

#### Scenario: Default
- **WHEN** `DOLPH_MODEL` is not set and a prompt is sent
- **THEN** no model process is started

### Requirement: Model failure changes nothing
A model call SHALL have a time limit. On a timeout, an error or an answer that cannot be read, the hook SHALL act as if model assist were off.

#### Scenario: Timeout
- **WHEN** the model does not answer in time at Stop
- **THEN** all pending pairs are offered

### Requirement: Calls are bounded and safe
A model call SHALL go through the user's installed Claude Code, send only redacted text, give the model no tools, and not run the plugin's hooks inside itself. Its answer SHALL only select among items the plugin sent.

#### Scenario: Secret in a prompt
- **WHEN** a prompt holding a `.env` value is judged
- **THEN** the text sent holds `[redacted]` instead

#### Scenario: No recursion
- **WHEN** the model process starts
- **THEN** the plugin's hooks in it do nothing

#### Scenario: Unknown answer
- **WHEN** the model names a rule id that was not sent
- **THEN** it is ignored

### Requirement: Relevance of task rules
With model assist on, when no `prompt:` pattern matches a user prompt and there are task rules not yet shown, the plugin SHALL ask the model which apply and add those to context. It SHALL NOT remove a regex match and SHALL NOT deny a call.

#### Scenario: Different words
- **WHEN** a rule matches `prompt: migrat` and the user asks `add a column to the tasks table`
- **THEN** the rule is added if the model says it applies

### Requirement: Filtering failure lessons
With model assist on, the plugin SHALL ask the model which pending failure pairs show how the project works and SHALL offer only those. When none do, the Stop hook SHALL NOT block.

#### Scenario: Typo pair
- **WHEN** the only pending pair is a mistyped command and its correction, and the model rejects it
- **THEN** the Stop hook does not block

#### Scenario: Rejected pairs are not asked again
- **WHEN** the model rejects a pair at Stop
- **THEN** the pair is marked offered and the next Stop does not send it again

### Requirement: Model use is explained
The README SHALL say that model assist is off by default, how to turn it on, what is sent, when, and which model is used.

#### Scenario: Reader checks the README
- **WHEN** a user reads the privacy section
- **THEN** it names each of those points
