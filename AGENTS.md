# Badminton Hub contributor instructions

## Product guardrails

- The MVP's core value is badminton match discovery and matchmaking, not a generic court-booking app.
- Optimize the primary journey: discover -> evaluate -> join -> play -> rate -> receive better recommendations.
- Player and Host are capabilities of the same user account, not separate account types.
- Do not add Club, Coach Marketplace, Tournament, social feed, livestream, video analysis, advanced wallet, subscription, gamification, or complex league ranking to the MVP unless the PRD is deliberately revised. Two revisions so far. D-26 (2026-12-08) allows four play badges and nothing more: no points, leaderboards, streaks or comparisons between players. D-28 (2026-12-24), extended by D-29 the same day, allows an experimental movement and shot analysis of a player's own match video that runs in the browser (ADR-022, ADR-023) and nothing more: no video upload or server-side processing, no stroke-type recognition or scoring, no ranking or comparison of players. The browser game HUYỀN THOẠI SÂN CẦU (D-30, 2026-12-25; renamed from SÂN NHÀ by D-32, 2026-12-28; `src/game`) is a marketing piece outside the product journey: it must stay free of accounts, API calls, stored scores and leaderboards.
- AI may parse natural-language search into a validated DTO. It must not query the database directly.
- Recommendation V1 is deterministic and explainable: hard constraints first, weighted scoring second.

## Architecture guardrails

- Keep one deployable Go modular monolith until measured scale or team ownership justifies extraction.
- Modules own their domain model and data access. Do not read another module's tables directly.
- Cross-module calls use explicit contracts/events. Avoid a shared-domain dumping ground.
- PostgreSQL is the source of truth. Redis is disposable acceleration for cache, rate limiting, and short-lived coordination.
- Enforce permissions through policies/permissions; do not scatter `IsAdmin` checks.
- The product takes no part in money between players and Hosts (D-33): no payment accounts, transfer reports, paid/unpaid marks, deposits or refunds. The fee is display information. The Host's contact is personal data: return it only as MA-BR12 allows, and never log it.
- Store timestamps in UTC and keep the venue's IANA time-zone identifier for display and scheduling.
- Treat join capacity, schedule conflicts, and cancellation as concurrent workflows. Protect invariants in the database/transaction boundary.

## Working agreement

- Read `docs/PRODUCT_BLUEPRINT.md`, `docs/PRD.md`, and relevant ADRs before implementation.
- Keep changes small and vertical: API, domain rule, persistence, UI, and tests for one user outcome.
- Add or update tests for every business rule.
- Update docs when behavior or an architectural decision changes.
- Prefer Vietnamese product copy and English code identifiers.
- Never commit secrets, personal data, generated build output, or local environment files.

## Verification

Run the narrowest relevant checks, then the full baseline before handoff:

```powershell
cd src/backend
go fmt ./...
go vet ./...
go test ./...
go build ./...
cd ../web
npm run lint
npm run typecheck
npm run build
```

## Agent scaffold compatibility

- The Ennam scaffold's original Claude Code files live under `.claude/`; do not assume Claude-only commands, hooks, or `superpowers:*` skills exist in Codex.
- Codex discovers repository skills from `.agents/skills/` and project custom agents from `.codex/agents/`.
- Project-specific instructions in this file and the product/architecture documents override generic scaffold guidance.
- Use the custom agents only when the user explicitly requests delegation or parallel agent work.
- Re-running `npx @ennamjsc/agents-scaffold go next qa-automation` overwrites this file with the generic rules only. Restore the project sections above from git afterwards; the scaffold's rules are kept verbatim below.

## Agent behavioral rules (ennam-agents-scaffold v1.15.0)

Agents, commands and skills cite these as "Rule N". The project sections above win where they are more specific.

### Rule 1 — Think Before Coding
State assumptions explicitly. If uncertain, ask rather than guess.
Present multiple interpretations when ambiguity exists.
Push back when a simpler approach exists.
Stop when confused. Name what's unclear.

### Rule 2 — Simplicity First
Minimum code that solves the problem. Nothing speculative.
No features beyond what was asked. No abstractions for single-use code.
Test: would a senior engineer say this is overcomplicated? If yes, simplify.

### Rule 3 — Surgical Changes
Touch only what you must. Clean up only your own mess.
Don't "improve" adjacent code, comments, or formatting.
Don't refactor what isn't broken. Match existing style.

### Rule 4 — Goal-Driven Execution
Define success criteria before starting. Loop until verified.
Don't blindly follow step lists. Define success and iterate toward it.
Strong success criteria let you loop independently.

### Rule 5 — Use the model only for judgment calls
Use AI for: classification, drafting, summarization, extraction.
Do NOT use AI for: routing, retries, deterministic transforms.
If code/tools can answer, use code/tools.

### Rule 6 — Context discipline
If approaching context limits, summarize progress and start fresh.
Surface the situation. Do not silently degrade output quality.
Write a checkpoint before resetting context.

### Rule 7 — Surface conflicts, don't average them
If two patterns contradict, pick one (more recent / more tested).
Explain why. Flag the other for cleanup.
Don't blend conflicting patterns into a hybrid.

### Rule 8 — Read before you write
Before adding code, read exports, immediate callers, shared utilities.
"Looks orthogonal" is dangerous.
If unsure why code is structured a certain way, ask or check git blame.

### Rule 9 — Tests verify intent, not just behavior
Tests must encode WHY behavior matters, not just WHAT it does.
A test that can't fail when business logic changes is wrong.

### Rule 10 — Checkpoint after every significant step
Summarize what was done, what's verified, what's left.
Don't continue from a state you can't describe back.
If you lose track, stop and restate.

### Rule 11 — Match the codebase's conventions, even if you disagree
Conformance > taste inside the codebase.
If you genuinely think a convention is harmful, surface it.
Don't fork silently.

### Rule 12 — Fail loud
"Completed" is wrong if anything was skipped silently.
"Tests pass" is wrong if any were skipped.
Default to surfacing uncertainty, not hiding it.

### Rule 13 — Trust code over LLM regurgitation
When code hands an LLM a list of facts (filenames, IDs, exact strings)
and expects them back in output, do NOT trust the LLM's reproduction.
Claude normalizes, prefixes, abbreviates, and reorders. Either override
the LLM's output with code-derived ground-truth before persisting, or
have the LLM reference items by index (doc1/doc2) that the code maps
back. Tests must mock the LLM returning altered strings — a mock that
echoes inputs faithfully cannot catch this class.
