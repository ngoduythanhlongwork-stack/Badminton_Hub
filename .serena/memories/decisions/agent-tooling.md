# Decision: agent tooling for Badminton Hub (2026-12-03)

Branch `infra/agents-scaffold-refresh`. Chosen by the user; applies to every Claude Code / Codex session in this repo.

## Scaffold
- ennam-agents-scaffold v1.15.0, profiles `go next qa-automation`, workflow `engineering-full`.
- `qa-maestro` removed (no mobile app). Playwright specs go in `src/web/e2e/` via the `qa-playwright` skill.
- `AGENTS.md` = project rules + the scaffold's 13 rules (a scaffold re-run overwrites it; restore from git).
- Project facts live in the CLAUDE.md profile above the scaffold markers; the managed block is regenerated on re-run and must be re-corrected (Go 1.26, embedded migrations, `cmd/api`, Next 16 via context7).

## MCP (`.mcp.json`)
- Only `serena` (`--context claude-code --project-from-cwd`, works in worktrees) and `context7`.
- `figma` and `jira` removed: no tokens, not used. A scaffold re-run adds them back; delete again.

## Plugins (project `.claude/settings.json`)
- Enabled: superpowers (official), gopls-lsp, typescript-lsp, playwright.
- Disabled here: frontend-design, postman, prompts.chat, superpowers@superpowers-dev, context7 plugin (duplicate of `.mcp.json`).

## Design skills
- impeccable 4.13.1 for every screen including the landing page; hooks in shared settings; telemetry off.
- taste-skill rejected: install scan rated it CRITICAL (Gen Agent Trust Hub), 38 MB / 1,631 files with scripts. Not committed. Reinstall only after a fresh review.
- `DESIGN.md` is the single token source.

## Serena memories
- `.serena/project.yml` (go + typescript) and memories are committed, so worktree sessions see them.
