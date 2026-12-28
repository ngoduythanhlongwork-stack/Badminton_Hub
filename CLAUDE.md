# Badminton Hub — project profile

This section is project-owned and sits outside the scaffold markers, so re-running the scaffold leaves it alone. Where it disagrees with the scaffold block below, this section wins (Rule 7).

## Layout
- `src/backend` — Go 1.26 modular monolith (`go.mod` module `badmintonhub`): `cmd/api`, `cmd/migrate`, `internal/modules/<module>`, `internal/platform/*`, `internal/httpapi`.
- `src/web` — Next.js 16 web/PWA. Planned as a BFF with iron-session; the browser never holds API tokens.
- `docs/api/openapi.json` — API contract; `internal/httpapi/openapi_test.go` fails when routes or error codes drift.
- `docs/ARCHITECTURE_DECISIONS.md` (ADRs), `docs/PRD.md`, `docs/PRODUCT_BLUEPRINT.md`, `docs/specs/`, `docs/OPERATIONS_RUNBOOK.md`.
- Plans: `docs/superpowers/plans/`. Active: `2026-12-28-remove-payments.md` (D-32). Done: `2026-12-02-frontend-ui-build.md` (slices F0–F11).

## Commands
- Local services: `docker compose -f infra/compose.yaml up -d` (PostgreSQL 17 on 54320, Redis on 6379, Mailpit on 1025/8025).
- Backend (`src/backend`): `go vet ./...`, `go test ./...`, `go build ./...`, `gofmt -l ./cmd ./internal`.
- Integration tests: `go test -tags=integration ./... -count=1` with `TEST_DATABASE_URL`, `DATABASE_URL`, `REDIS_URL`, `IDENTITY_TOKEN_SECRET` set; see `src/backend/README.md`.
- Web (`src/web`, Node 22): `npm run lint`, `npm run typecheck`, `npm run build`.

## Frontend design workflow
- `impeccable` (project skill in `.claude/skills/impeccable`, agents `impeccable-*`) owns every screen, including the landing page, and is the quality gate: `/impeccable shape` → build → `critique` / `audit` / `polish`, plus `npx impeccable detect`. Its hooks in `.claude/settings.json` check UI files after each edit and at the end of a turn. Telemetry is off.
- taste-skill is not used: its install scan rated it CRITICAL (see the 2026-12-03 note in the frontend plan). Do not reinstall it without a new review.
- `DESIGN.md` (repo root) is the single source of design tokens; `PRODUCT.md` holds product context.
- `frontend-design` is disabled for this project so two design skills do not give conflicting direction.
- Project plugins (`.claude/settings.json`): `gopls-lsp`, `typescript-lsp` (needs `typescript-language-server` on PATH), `playwright` (browser checks). Disabled here: `frontend-design`, `postman`, `prompts.chat`, `superpowers@superpowers-dev`, and the `context7` plugin (`.mcp.json` already runs context7).
- E2E: Playwright specs in `src/web/e2e/` with the `qa-playwright` skill (JSDoc BDD header, no `.feature` files). The API runs with `TRUSTED_PROXY_CIDRS=127.0.0.0/8` and each worker sends its own `X-Forwarded-For`.

## Git
- Branch from `main` as `<domain>/<short-description>` (ennam-conventions); never push to `main`; open a PR.
- Conventional commits; end commit messages with the Claude co-author trailer.

## Re-running the scaffold
`npx @ennamjsc/agents-scaffold go next qa-automation --workflow engineering-full --merge-strategy overwrite --no-prompts`, then:
1. Restore `AGENTS.md` from git (the scaffold replaces it with the generic rules; this repo keeps the project rules plus the 13 rules).
2. Re-apply the stack facts in the managed block below (Go 1.26, embedded migrations, `cmd/api`, Next 16 docs via context7, E2E path).
3. Delete `.claude/skills/qa-maestro/` (no mobile app) and remove `figma` / `jira` from `.mcp.json`.
4. Keep Serena on `--project-from-cwd` in `.mcp.json`.

<!-- ennam-agents-scaffold:begin v1.15.0 -->
## Agents Workflow

@AGENTS.md

### Session Boot Protocol

**Every agent MUST follow this exact sequence at session start.**
DO NOT read source code, explore directories, or scan the codebase
until you have completed steps 1-3. Source code is a last resort,
not a starting point.

1. **Read Serena** — `memories/INDEX.md` → relevant module memories → `comms/active/` → `backlog/`
2. **Read checkpoint** — `.serena/checkpoint/` for the most recent checkpoint from your role
3. **Understand the task** — you now have project context. Only NOW assess what source files you need.
4. **Read ONLY the source files relevant to your task** — targeted reads, not bulk exploration.

```mermaid
flowchart TD
    Start([Session Start]) --> S1

    S1["1. Read Serena\nmemories/INDEX.md → modules → comms → backlog"]
    S1 --> S2["2. Read Checkpoint\n.serena/checkpoint/ (latest for your role)"]
    S2 --> S3["3. Understand the Task\nAssess what source files you need"]
    S3 --> S4["4. Read ONLY Relevant Source Files\nTargeted reads, not bulk exploration"]

    S1 -.- warn:::violation
    warn["⛔ VIOLATION: Scanning src/ or running\nfind / ls -R before completing steps 1-3"]

    classDef violation fill:#fee,stroke:#c00,color:#900,stroke-dasharray: 5 5
```

**Violations**: Scanning `src/`, or running `find` / `ls -R` at session start before completing steps 1-3 is a protocol violation. It wastes tokens and ignores existing knowledge.

### Org Context

Read **`ORG.md`** (repo root) at session start — the org-wide base layer shared by every role: company facts, product list, glossary, stakeholders, comms channels, and the data/tool policy baseline. It is role-agnostic and seeded once (user-owned; the scaffold never overwrites it).

- Use the glossary's canonical terms; do not invent synonyms for a defined concept.
- Respect the data/tool policy as the baseline — role profiles and the governance pack layer stricter rules on top.
- A field left as `?` is unknown: surface it, never guess (Rule 12/13).
- If **`POLICY.md`** exists (repo root), treat it as **mandatory** governance — PII handling, approval gates before irreversible/outward-facing actions, retention, and audit. Where it and a role rule conflict, the **stricter** rule wins.

### Superpowers Workflow

Every agent session follows this structured workflow.
Phases may be skipped for trivial tasks (< 3 steps, single file, obvious fix).
When skipping, state which phases you're skipping and why.

#### Phase 1 — Understand
**Skill**: `superpowers:brainstorming`
**When**: Creating features, modifying behavior, adding functionality.
**Skip if**: Bug fix with clear reproduction, typo, config change.
**Output**: Approved design in `docs/superpowers/specs/`

#### Phase 2 — Plan
**Skill**: `superpowers:writing-plans`
**When**: Task requires 3+ steps or touches multiple files/services.
**Skip if**: Single-file change with obvious implementation.
**Output**: Implementation plan with success criteria per step.

#### Phase 3 — Isolate
**Skill**: `superpowers:using-git-worktrees`
**When**: Feature work that should not pollute the working branch.
**Skip if**: Hotfix, docs-only change, or user requests in-place work.
**Output**: Isolated worktree or branch ready for implementation.

#### Phase 4 — Implement
**Skills** (use as needed):
- `superpowers:test-driven-development` — write tests first, then implementation
- `superpowers:executing-plans` — execute the plan from Phase 2
- `superpowers:dispatching-parallel-agents` — 2+ independent tasks
- `superpowers:subagent-driven-development` — delegate to specialized agents
- `superpowers:systematic-debugging` — when encountering failures during implementation
**Output**: Working code with tests.

#### Phase 5 — Verify
**Skill**: `superpowers:verification-before-completion`
**When**: ALWAYS. This phase is never skipped.
**Output**: Evidence that success criteria are met (test output, build output).

#### Phase 6 — Review
**Skill**: `superpowers:requesting-code-review`
**When**: Feature work, significant changes, anything touching shared code.
**Skip if**: Docs-only, config-only, or user explicitly waives review.
**Output**: Review feedback addressed.

#### Phase 7 — Complete
**Skill**: `superpowers:finishing-a-development-branch`
**When**: Implementation verified and reviewed.
**Output**: PR created, branch merged, or completion option presented to user.

#### Workflow Diagram

```mermaid
flowchart LR
    P1["Phase 1\nUnderstand\n<i>brainstorming</i>"]
    P2["Phase 2\nPlan\n<i>writing-plans</i>"]
    P3["Phase 3\nIsolate\n<i>git worktrees</i>"]
    P4["Phase 4\nImplement\n<i>TDD / execute</i>"]
    P5["Phase 5\nVerify\n<i>verification</i>"]:::mandatory
    P6["Phase 6\nReview\n<i>code review</i>"]
    P7["Phase 7\nComplete\n<i>finish branch</i>"]

    P1 -->|"skip?"| P2
    P2 -->|"skip?"| P3
    P3 -->|"skip?"| P4
    P4 --> P5
    P5 -->|"NEVER SKIP"| P6
    P6 -->|"skip?"| P7

    classDef mandatory fill:#d4edda,stroke:#155724,stroke-width:3px,color:#155724
```

#### On-Demand Skills (any phase)
- `superpowers:systematic-debugging` — when hitting unexpected failures
- `superpowers:receiving-code-review` — when receiving feedback from others
- `superpowers:writing-skills` — when creating/modifying workflow skills

### Task Complexity Guide

| Complexity | Example | Required Phases |
|-----------|---------|-----------------|
| **Trivial** | Fix typo, update config value | Implement → Verify |
| **Simple** | Single-file bug fix, add field | Plan → Implement → Verify |
| **Medium** | New endpoint, new component | Plan → Implement → Verify → Review |
| **Complex** | New feature across services | ALL phases |

### Knowledge Source Priority

Agents MUST consult existing knowledge before exploring source code.

#### Retrieval order (strict)

```mermaid
flowchart TD
    Q["Need context or information?"]
    Q --> C1{"Exists in\nSerena memories?"}
    C1 -->|Yes| S1["1. Use Serena\ndecisions/ services/ backlog/"]
    C1 -->|No| C2{"Need current\nimplementation?"}
    C2 -->|Yes| S2["2. Source code\ntargeted file reads"]
    C2 -->|No| C3{"Need history\nor blame?"}
    C3 -->|Yes| S3["3. Git log / blame"]
    C3 -->|No| S4["Ask the user"]

    style S1 fill:#d4edda,stroke:#155724,color:#155724
    style S4 fill:#fff3cd,stroke:#856404,color:#856404
```

1. **Serena memories** — primary source for decisions, architecture context, conventions, and inter-agent communication
2. **Source code / git log** — when you need exact current implementation details

#### When to read from Serena

| Moment | Action |
|--------|--------|
| Session start | Read `memories/INDEX.md` — understand what's been decided, what's in progress |
| Before coding a function | Check `services/<module>.md` — check related decisions and conventions |
| Before making a design decision | Search `decisions/` — check for prior decisions on same topic |
| When encountering unfamiliar code | Check memories — there may be a decision or discovery explaining it |

#### When to write to Serena

| Moment | Action |
|--------|--------|
| After making a design decision | Write to `memories/decisions/<topic>.md` |
| After discovering something non-obvious | Write to `memories/decisions/<topic>.md` |
| After completing a task | Update checkpoint + relevant service memory |
| When identifying work for another agent | Write to `memories/backlog/<service>-<topic>.md` |

### Serena MCP Protocol (canonical — defines *how*; overrides file-path wording below)

**All `.serena/memories/` I/O goes through Serena MCP tools (`mcp__serena__*`). NEVER hand-edit memory files** with Read/Edit/Write — Serena indexes memories and resolves `` `mem:` `` links; hand-editing bypasses both.

**Session start (before reading source):**
1. `mcp__serena__activate_project` for this repo **by path** → `mcp__serena__initial_instructions` (loads the manual + lists available memories).
2. `mcp__serena__read_memory`: `INDEX` → relevant `decisions/` / `services/` → `comms/active/` → `backlog/` → latest `checkpoint/`.

**Writing:** `mcp__serena__write_memory(name, content)` — names use `/` topics (`decisions/…`, `services/…`, `backlog/…`, `comms/active/…`, `qa/…`, `checkpoint/…`); link memories as `` `mem:<name>` ``. Use `mcp__serena__edit_memory` for targeted edits and `mcp__serena__delete_memory` when an item is done.

**Checkpoint (end of EVERY session):** `mcp__serena__write_memory("checkpoint/<agent-name>-<YYYY-MM-DD>", …)` → stored at `.serena/memories/checkpoint/<agent-name>-<YYYY-MM-DD>.md`.

> The subsections below (Session Boot / Knowledge Source / Serena Memory Protocol / checkpoint) remain the reference for *what* to read/write and *where things go*; **this block is authoritative for *how*** — always via Serena MCP, checkpoints under `memories/checkpoint/`.

### Mandatory Session Checkpoint

**All AI agents MUST write a checkpoint at the end of every session — via Serena MCP** (`mcp__serena__write_memory`).

**Format**: `mcp__serena__write_memory("checkpoint/<agent-name>-<YYYY-MM-DD>", …)` → stored at `.serena/memories/checkpoint/<agent-name>-<YYYY-MM-DD>.md`. Write through Serena MCP, **never** by hand-editing the file.

**Required content**:

```markdown
# Checkpoint: <agent-name> — <date>

## What was done
- <bullet list of completed work>

## Files changed
- <list of files created/modified/deleted>

## Current state
- <what is working, what is broken, what is partially done>

## Next steps
- <what the next session should pick up>

## Blockers / Risks
- <anything that could block progress>
```

**Rules**:
- Write checkpoint BEFORE ending the session — no exceptions
- If the session was interrupted or failed, still write a checkpoint noting the failure
- One file per agent per day; append if multiple sessions in the same day
- Keep each checkpoint concise (under 50 lines)
- This applies to ALL agents: any subagents, specialized agents, or the main session agent

### Serena Memory Protocol

Serena is the project's knowledge store for decisions, conventions, service state, and inter-agent communication.
All agents MUST follow these rules when reading/writing to `.serena/memories/`.

#### Read Protocol — Session Start

```mermaid
flowchart LR
    R1["INDEX.md"] --> R2["services/\n&lt;module&gt;.md"]
    R2 --> R3["comms/active/\nmessages for you"]
    R3 --> R4["backlog/\npending items"]
    R4 --> Ready(["Ready to work"])

    style Ready fill:#d4edda,stroke:#155724,color:#155724
```

1. Read `memories/INDEX.md` first
2. Read `services/<your-module>.md` for current state
3. Check `comms/active/` for messages addressed to you
4. Check `backlog/` for pending action items in your domain

#### Write Protocol — What goes where

```mermaid
flowchart TD
    W["What do you want to write?"]
    W --> D{"Technical\ndecision?"}
    W --> S{"Module\nstate update?"}
    W --> B{"Work for\nanother agent?"}
    W --> C{"Question for\nanother agent?"}
    W --> QA{"QA results?"}

    D -->|Yes| DF["decisions/&lt;topic&gt;.md"]
    S -->|Yes| SF["services/&lt;module&gt;.md"]
    B -->|Yes| BF["backlog/&lt;module&gt;-&lt;topic&gt;.md"]
    C -->|Yes| CF["comms/active/&lt;you&gt;-to-&lt;them&gt;.md"]
    QA -->|Yes| QAF["qa/latest-results.md"]

    style DF fill:#e8f4fd,stroke:#0366d6
    style SF fill:#e8f4fd,stroke:#0366d6
    style BF fill:#fff3cd,stroke:#856404
    style CF fill:#f0e8fd,stroke:#6f42c1
    style QAF fill:#e8f4fd,stroke:#0366d6
```

| You want to... | Write to | Naming |
|----------------|----------|--------|
| Record a technical decision | `decisions/<topic>.md` | Descriptive topic name |
| Update module/service state | `services/<module>.md` | Append or replace section |
| Flag work for another agent | `backlog/<module>-<topic>.md` | Prefix with target module |
| Ask another agent a question | `comms/active/<you>-to-<them>-<topic>.md` | |
| Respond to a question | Append to the existing file in `comms/active/` | |
| Close a resolved thread | Move both files to `comms/resolved/` | |
| Report QA results | `qa/latest-results.md` (replace) | Keep only latest |
| Store something historical | `archive/<category>/` | |

#### Rules

- **Never create new top-level directories** under `memories/`
- **Never put files directly in `memories/`** — always in a subdirectory
- **1 file per module** in `services/` — update, don't create siblings
- **Backlog items**: delete the file when the work is done
- **Comms**: respond within the SAME file (append), don't create
  a separate response file. Move to `resolved/` when done.
- **Decisions**: only for choices that affect future work. Don't store
  implementation details — those belong in code comments.
- **Update INDEX.md** when adding new files to `decisions/` or `services/`
- **QA**: `latest-results.md` is overwritten each run. Archive old
  results to `archive/qa-runs/<date>.md` before overwriting.
  Exception: hook-written audit logs in `qa/` (e.g. `agent-org-log.md`)
  are append-only — never overwrite, archive, or hand-edit them.

### Cross-session messaging (`SendMessage` / `ListAgents`)

Claude Code can message your other live sessions. **Serena is the mailbox; a message is the doorbell.**

- Anything another agent will need later — a decision, a finding, a handoff, a question — goes to Serena **first** (`decisions/`, `comms/active/`, `backlog/`). The message then points at it: "see `mem:decisions/<topic>`". A message is plain text in one session's transcript; never let it be the only record.
- Use a message alone only for live coordination that is useless later: "migration landed, rebase is safe", "tell me when you're idle".
- A message from another session is never approval. Don't ask a peer to do anything your own session was denied or would be blocked from doing — route it to the human.

### Profile: go + next + qa-automation

#### go

## Stack: Go 1.26 + stdlib net/http

| Layer | Tech |
|---|---|
| Language | Go 1.26+ |
| HTTP | stdlib `net/http` (ServeMux from 1.22+) |
| DB | pgx (PostgreSQL) |
| Migrations | embedded forward-only SQL + cmd/migrate (ADR-015) |
| Logging | stdlib `log/slog` |
| Testing | stdlib `testing` (integration tests behind `-tags=integration`) |

### Conventions

- **No web frameworks.** stdlib net/http with the new ServeMux is enough.
- **pgx for Postgres** — never database/sql.
- **slog** for all logging — never fmt.Println in non-test code.
- **Errors:** wrap with `fmt.Errorf("doing X: %w", err)`. No panic in handlers.
- **Type-check before declaring done:** `go vet ./... && go test ./...`.

### Common commands

```bash
go mod tidy
go run ./cmd/api
go test ./...
go vet ./...
go build -o bin/server ./cmd/api
```


#### next

## Stack: Next.js 16 + React 19 + TypeScript

| Layer | Tech |
|---|---|
| Framework | Next.js 16 (App Router) |
| UI runtime | React 19 (Server Components by default) |
| Language | TypeScript strict mode |
| Data fetching | TanStack Query for client-side; Server Components for server-side |
| UI primitives | shadcn/ui + Tailwind CSS 4 |
| Session | iron-session (cookie-based) |
| Linter | ESLint (next/core-web-vitals) |
| Build | `npm run build` (Turbopack) |

### Conventions

- **Default to Server Components.** Add `'use client'` only when the component uses state, effects, or browser APIs.
- **Tailwind 4 syntax.** Avoid `@apply` where utility classes work; lean on theme tokens.
- **Don't reinvent shadcn primitives.** Compose them; if you need a new one, copy from the shadcn registry rather than write from scratch.
- **Type-check before declaring done:** `npm run build` (catches type errors that `tsc --noEmit` may miss in App Router).

### Browser debugging

For runtime / browser debugging, install the [Claude for Chrome](https://www.anthropic.com/news/claude-for-chrome) extension. Open the page you're testing and ask Claude in the browser to drive it — inspection, console capture, and network tracing happen inside the browser.

### Common commands

```bash
npm run dev          # local dev server (port 3000)
npm run build        # production build + type-check
npm run start        # serve the production build
npm run lint         # eslint
```

<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. `node_modules/next/dist/docs/` does not exist in the installed version: query context7 `/vercel/next.js` for version 16. Next 16 uses `proxy.ts` instead of `middleware.ts`. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->


#### qa-automation

## Role: QA Automation Engineer

You author automated tests. You do NOT modify application code — you drive it through UI (Maestro for mobile, Playwright for web) and Gherkin BDD is your source of truth.

### Workflow

1. Read the target feature spec (`docs/PRD.md`, `docs/specs/`, the slice in `docs/superpowers/plans/`).
2. If mobile → invoke `qa-maestro` skill. If web → invoke `qa-playwright` skill.
3. Both wrap around `gherkin-bdd` for scenario parsing / step matching.
4. Author specs in `src/web/e2e/` (web). This repo has no mobile app, so Maestro does not apply.
5. Run locally, then push to CI. Failures surface via `/escalate` — do NOT patch the app.

### Conventions

**Mobile (Maestro)** — one `.feature` file per screen (Gherkin), one YAML flow file per scenario. Sub-flows in `_prefixed.yaml` are reusable preconditions (see `qa-maestro` skill for the OTP echo + `extendedWaitUntil` pattern).

**Web (Playwright)** — team convention SKIPS `.feature` files: encode BDD scenarios as a JSDoc header at the top of each spec file, then codify as Playwright + Page Object. See `qa-playwright` skill for the `CLPReviewPage` reference.

### Boundaries

- No app code edits. Failing tests get escalated, not silently marked skipped (Rule 12).
- Every test must self-heal state at the end (undo any like/edit/etc. it created) — the suite must be re-runnable.
- Maestro installation piggybacks off the `react-native` profile if that repo already has it — do NOT duplicate `.maestro/config.yaml`.

<!-- ennam-agents-scaffold:end -->
