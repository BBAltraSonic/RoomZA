---
name: pstack-workflow
description: "User chose pstack as the Claude Code workflow on 2026-10-30, replacing the plan, research and review skills"
metadata:
  type: feedback
---

Use pstack (`pstack@cursor-plugins`, installed at user scope) for planning, codebase research and code review. The user replaced the `plan`, `research`, `code-review`, `comprehensive-review` and `cross-review` skills with it on 2026-10-30.

**Why:** The user read the pstack guide and said to delete similar skills and use this one.

**How to apply:** `pstack:poteto-mode` has `disable-model-invocation: true`, so the user starts it by typing `/pstack:poteto-mode`; other pstack skills are read from the plugin's `skills/<name>/SKILL.md`, per `docs/harness/claude-code.md`. Do not point the user back to the removed skills. Their source folders remain in `~/.agents/skills`, and re-linking one into `~/.claude/skills` restores it. `init`, `playwright`, `skill-creator` and Kiro's gstack skills were deliberately kept.
