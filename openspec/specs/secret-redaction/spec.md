# secret-redaction Specification

## Purpose

Guarantees that nothing the plugin keeps between sessions holds a secret, by forcing every persisted write through one path that redacts first.

## Requirements

### Requirement: Single write path
Every file the plugin persists (rule files, the `CLAUDE.md` block, `.dolph/` files) SHALL be written through one write function that redacts the content before it reaches disk.

#### Scenario: No other writer
- **WHEN** the plugin's scripts are searched for file-writing calls
- **THEN** the only call site that writes files is the single write function (enforced by a test)

#### Scenario: Secret in a rule's name
- **WHEN** a new rule's text starts with a secret
- **THEN** neither the file content nor the file name holds it

### Requirement: User text is left as written
Redaction SHALL apply to what the plugin writes, not to the user's own text in `CLAUDE.md` outside the plugin block.

#### Scenario: User line that looks secret
- **WHEN** `CLAUDE.md` holds a user line with a secret-named assignment and the plugin rewrites its block
- **THEN** that line is byte-identical

### Requirement: Writes confined to memory locations
The write path SHALL refuse any target outside `<project>/.claude/rules/dolph/`, `<project>/.claude/dolph/rules/`, `<project>/.claude/dolph/retired/`, `<project>/.dolph/` and `<project>/CLAUDE.md`, including targets reached through `..` or symlinks.

#### Scenario: Path escape refused
- **WHEN** a write targets `<project>/.claude/rules/dolph/../../settings.json`
- **THEN** the write fails and no file changes

#### Scenario: Match rule folder allowed
- **WHEN** a write targets `<project>/.claude/dolph/rules/test-before-push.md`
- **THEN** the file is written, redacted

#### Scenario: Retired folder allowed
- **WHEN** a write targets `<project>/.claude/dolph/retired/legacy-frozen.md`
- **THEN** the file is written, redacted

#### Scenario: Rest of .claude/dolph refused
- **WHEN** a write targets `<project>/.claude/dolph/other.md`
- **THEN** the write fails and no file changes

### Requirement: Known token shapes are masked
The write path SHALL replace any substring matching a known secret shape with `[redacted]`. The base set covers at least: Anthropic/OpenAI `sk-` keys, GitHub tokens (`ghp_`, `gho_`, `ghs_`, `ghu_`, `ghr_`, `github_pat_`), npm tokens, AWS access key ids, Slack tokens, PEM private key blocks, a user and password written inside a URL, and bearer tokens.

#### Scenario: Token in a rule
- **WHEN** a rule's why text contains `ghp_` followed by 36 letters and digits
- **THEN** the written file contains `[redacted]` and not the token

#### Scenario: Credential in URL
- **WHEN** content contains a `postgres` URL that carries a user and a password before the host
- **THEN** the written content keeps the scheme and host but not the password

### Requirement: Secret-like assignments are masked
The write path SHALL mask the value in `NAME=value` or `NAME: value` when NAME contains `KEY`, `TOKEN`, `SECRET`, `PASSWORD`, `PASSWD` or `CREDENTIAL` (case-insensitive), keeping the name.

#### Scenario: Assignment
- **WHEN** content contains `STRIPE_SECRET_KEY=abc123xyz789`
- **THEN** the written content contains `STRIPE_SECRET_KEY=[redacted]`

### Requirement: Project .env values are masked
The write path SHALL read the values in the project's `.env` and `.env.*` files (except `.env.example`, `.env.sample`, `.env.template`) and replace every occurrence of a value of 6 or more characters with `[redacted]`. Files in the project root and in subfolders down to 3 levels below it are read, except inside `.git`, `node_modules`, folders whose names start with a dot, and known dependency and build folders. These values SHALL never be cached on disk.

#### Scenario: Plain value from .env
- **WHEN** `.env` has `DB_HOST_PASS=correcthorse` and a rule text mentions `correcthorse`
- **THEN** the written rule contains `[redacted]` instead

#### Scenario: Short or example values ignored
- **WHEN** `.env` has `DEBUG=1` and `.env.example` has `API_KEY=changeme`
- **THEN** content containing `1` or `changeme` is written unchanged

#### Scenario: Nested .env file
- **WHEN** `apps/api/.env.local` has `SERVICE_PASS=batterystaple` and a failure log entry mentions `batterystaple`
- **THEN** the stored entry contains `[redacted]` instead

#### Scenario: Dependency folders skipped
- **WHEN** `node_modules/pkg/.env` has `FIXTURE=fixturevalue`
- **THEN** content containing `fixturevalue` is written unchanged

#### Scenario: Too deep
- **WHEN** a `.env` file sits 4 folders below the project root
- **THEN** its values are not read

### Requirement: Redaction failure blocks the write
If redaction itself fails, the write path SHALL NOT write the content.

#### Scenario: .env is a folder
- **WHEN** `.env` is a directory (a virtualenv)
- **THEN** it is ignored and writes go ahead

#### Scenario: Unreadable .env
- **WHEN** a `.env` file exists but cannot be read
- **THEN** the write is refused and no file changes

### Requirement: More token shapes are masked
Besides the base set, the write path SHALL mask Hugging Face (`hf_`), GitLab (`glpat-`), SendGrid (`SG.`), DigitalOcean (`dop_v1_`), Shopify (`shpat_`, `shpss_`, `shpca_`, `shppa_`) and Google OAuth access (`ya29.`) tokens, Twilio API keys (`SK` and 32 hex digits), and the value after `Authorization: Basic`.

#### Scenario: Added shapes
- **WHEN** content contains a `glpat-` token, an `hf_` token, a SendGrid `SG.` key and `Authorization: Basic` followed by a base64 value
- **THEN** the written content holds `[redacted]` in place of each value, and the word `Basic` is kept

#### Scenario: Look-alikes kept
- **WHEN** content contains a 40-digit commit id, a rule id such as `skip-flaky-tests` and the word `SKU1234`
- **THEN** the written content is unchanged

### Requirement: Stored files are swept
At session start and at the end of each turn, the plugin SHALL re-redact every file it owns: rule files in its rule folders, retired rules, its state file and its block in `CLAUDE.md`. A file SHALL be rewritten only if redaction changes it, and only through the redacting write path. The user's own `CLAUDE.md` lines SHALL stay byte-identical.

#### Scenario: Secret written around the write path
- **WHEN** a rule file in `.claude/rules/dolph/` holds a `ghp_` token that was put there by a Bash command
- **THEN** at the next turn end the file holds `[redacted]` and not the token, and its other content is unchanged

#### Scenario: .env value added later
- **WHEN** a rule saved yesterday mentions `correcthorse` and today `.env` gains `DB_PASS=correcthorse`
- **THEN** at the next session start the rule file holds `[redacted]` instead

#### Scenario: Clean files untouched
- **WHEN** the sweep runs and no owned file holds a secret
- **THEN** no file is rewritten and every modification time is unchanged

#### Scenario: Claude is told
- **WHEN** the session start sweep cleans 2 files
- **THEN** the session start context says that 2 stored files were cleaned of secrets, without quoting any secret

#### Scenario: Sweep cannot read .env
- **WHEN** a `.env` file exists but cannot be read
- **THEN** the sweep changes no file and the hook still exits without error

### Requirement: Direct edits that hold a secret are refused
The PreToolUse hook SHALL deny a `Write`, `Edit`, `MultiEdit` or `NotebookEdit` call whose target is a plugin memory location (its rule folders, retired folder, `.dolph/` or `CLAUDE.md`) when the new text it would write holds something the redactor masks. The deny reason SHALL name the `remember` command and SHALL NOT quote the secret.

#### Scenario: Write with a token refused
- **WHEN** Claude calls `Write` on `.claude/rules/dolph/deploy.md` with content holding an `sk-` key
- **THEN** the call is denied and the reason holds no part of the key

#### Scenario: Clean edit allowed
- **WHEN** Claude calls `Edit` on `.claude/rules/dolph/deploy.md` with a `new_string` that holds no secret
- **THEN** the hook does not deny it

#### Scenario: Other files not checked
- **WHEN** Claude calls `Write` on `src/config.js` with content holding an `sk-` key
- **THEN** this requirement does not deny it

### Requirement: Hook output is redacted
Everything a plugin hook prints for Claude (context, deny and block reasons) SHALL pass through the same redactor as stored content. If redaction fails, the hook SHALL print no context; a deny SHALL still be sent, with a fixed reason that holds no rule text, file content or secret. Lists of rules in hook output SHALL NOT be shaped so that a rule id reads as the name of a secret.

#### Scenario: Hand-edited rule shown
- **WHEN** a rule file holds a `.env` value that the sweep has not yet cleaned and a matching prompt shows that rule
- **THEN** the context Claude receives holds `[redacted]` instead of the value

#### Scenario: Redaction fails
- **WHEN** a `.env` file cannot be read while a hook runs
- **THEN** the hook prints no context and exits 0

#### Scenario: Redaction fails on a deny
- **WHEN** a `.env` file cannot be read and a blocked action is called
- **THEN** the call is denied with a fixed reason that holds no rule text

#### Scenario: Secret-named rule id
- **WHEN** a rule with id `use-token` is shown by a hook
- **THEN** its text is not masked because of its id

### Requirement: No entry point stores a planted secret
After known secrets are planted in `.env` files, prompts, Bash commands, Bash errors and rule text, and every hook and command of the plugin has run on them, no file under the project except the `.env` files SHALL hold any of those secrets. This SHALL be checked by an automated test.

#### Scenario: Full run with planted secrets
- **WHEN** the test drives SessionStart, UserPromptSubmit, PreToolUse, PostToolUseFailure, PostToolUse, Stop and the remember, break, retire and tidy commands with planted secrets
- **THEN** a scan of every file under the project, except the `.env` files, finds none of the planted secrets
