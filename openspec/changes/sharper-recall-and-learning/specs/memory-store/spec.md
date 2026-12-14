# Spec Delta

## REMOVED Requirements

### Requirement: Plugin-owned CLAUDE.md block
**Reason**: No plugin version ever created the block. Project-wide rules are rule files that Claude Code loads itself, so a block would repeat them.
**Migration**: None. A hand-made `<!-- dolph:start -->` block is left as the user's own text.
