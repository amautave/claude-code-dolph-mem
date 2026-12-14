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
The write path SHALL read the values in the project's `.env` and `.env.*` files (except `.env.example`, `.env.sample`, `.env.template`) and replace every occurrence of a value of 6 or more characters with `[redacted]`. These values SHALL never be cached on disk.

#### Scenario: Plain value from .env
- **WHEN** `.env` has `DB_HOST_PASS=correcthorse` and a rule text mentions `correcthorse`
- **THEN** the written rule contains `[redacted]` instead

#### Scenario: Short or example values ignored
- **WHEN** `.env` has `DEBUG=1` and `.env.example` has `API_KEY=changeme`
- **THEN** content containing `1` or `changeme` is written unchanged

### Requirement: Redaction failure blocks the write
If redaction itself fails, the write path SHALL NOT write the content.

#### Scenario: .env is a folder
- **WHEN** `.env` is a directory (a virtualenv)
- **THEN** it is ignored and writes go ahead

#### Scenario: Unreadable .env
- **WHEN** a `.env` file exists but cannot be read
- **THEN** the write is refused and no file changes
