# Badminton Hub

Badminton Hub is a mobile-first platform that helps badminton players find the right game, with the right players, at the right time.

> Product promise: **Muốn đánh cầu — luôn có kèo phù hợp.**

The MVP is a matchmaking product. Court discovery supports that core loop; Hosts
arrange courts outside the app and receive Player transfers directly. Coach, club,
tournament, full social and video-analysis capabilities remain later-phase verticals.

## Source of truth

Read these documents before changing product behavior:

1. [`docs/PRODUCT_BLUEPRINT.md`](docs/PRODUCT_BLUEPRINT.md) — vision, users, value proposition, product loop, and phase boundaries.
2. [`docs/PRD.md`](docs/PRD.md) — MVP requirements, rules, acceptance criteria, and out-of-scope list.
3. [`docs/ROADMAP.md`](docs/ROADMAP.md) — delivery sequence and validation gates.
4. [`docs/ARCHITECTURE_DECISIONS.md`](docs/ARCHITECTURE_DECISIONS.md) — technical decisions and constraints.
5. [`AGENTS.md`](AGENTS.md) — durable instructions for Codex and contributors.
6. [`docs/specs/README.md`](docs/specs/README.md) — PO-approved business specifications, decisions and acceptance traceability.
7. [`docs/BACKEND_IMPLEMENTATION_PLAN.md`](docs/BACKEND_IMPLEMENTATION_PLAN.md) — backend vertical slices, technical gates and Definition of Done.

The HTTP API contract is [`docs/api/openapi.json`](docs/api/openapi.json) (OpenAPI 3.1, `/api/v1`); `go test ./internal/httpapi` fails when it drifts from the registered routes.

If documents conflict, use this order: `PRD` for MVP behavior, `PRODUCT_BLUEPRINT` for product intent, then `ROADMAP`. Record any intentional change as a new architecture/product decision; do not silently widen scope.

## Repository layout

```text
src/
  backend/        Go modular monolith (cmd/api, internal/modules)
  web/            Next.js App Router, mobile-first PWA
tests/
  README.md       test strategy; Go tests live beside their packages
docs/             product and architecture source of truth
infra/            local infrastructure
```

## Local prerequisites

- Go 1.26 or newer ([official downloads](https://go.dev/dl/))
- Node.js 20.9 or newer
- npm 10 or newer
- Docker Desktop (for PostgreSQL and Redis)

## Getting started

```powershell
docker compose -f infra/compose.yaml up -d
cd src/backend
$env:DATABASE_URL="postgres://badminton_hub:local_only_change_me@localhost:54320/badminton_hub?sslmode=disable"
$env:REDIS_URL="redis://localhost:6379/0"
$env:IDENTITY_TOKEN_SECRET="local_only_change_me_identity_token_secret_32_bytes"
go run ./cmd/api
```

In a second terminal:

```powershell
cd src/web
npm install
npm run dev
```

Default local URLs:

- Web: `http://localhost:3000`
- API health: `http://localhost:5080/health`
- PostgreSQL: `localhost:54320` (container port `5432`)
- Redis: `localhost:6379`
- Mailpit (development email inbox): `http://localhost:8025`, SMTP `localhost:1025`

To receive verification and reset emails locally, set `EMAIL_DELIVERY=smtp`, `SMTP_HOST=localhost`,
`SMTP_PORT=1025`, `EMAIL_FROM=no-reply@badmintonhub.local` and `WEB_BASE_URL=http://localhost:3000`
(see `.env.example`), then open `http://localhost:8025`. Without `EMAIL_DELIVERY=smtp` the API only
captures email in memory.

The Go API reads process environment variables, not `.env` files automatically.
For example, set `$env:HTTP_ADDR="127.0.0.1:5080"` before starting the API.
Set DATABASE_URL and REDIS_URL using the local values above or your own services.
The API connects to PostgreSQL and Redis; `GET /ready` checks their availability.
See [backend setup and verification](src/backend/README.md). Never commit credentials.

### End-to-end tests

Registration is limited to 10 per hour per source; forgot-password to 30 requests per hour per source
and one request per 60 seconds for each (email, source) pair. Every local request comes from `127.0.0.1`. For end-to-end runs,
start the API with `$env:TRUSTED_PROXY_CIDRS="127.0.0.0/8"` and have each test worker send a distinct
`X-Forwarded-For` address outside `127.0.0.0/8` (for example `198.51.100.N`), so workers get separate
rate-limit sources. Use unique emails per run
(for example with a run ID), because the forgot-password gap and the limits are stored in PostgreSQL
and survive API restarts.

## Current status

Business specification 1.0 is PO-approved. Backend R3 is verified through `/api/v1`: the complete
matchmaking loop now covers identity/onboarding, venue and match discovery, joining, the Host's
contact (payments were removed, D-33), reminders, attendance, completion, review, correction-aware
reliability, match-room communication, moderation and deterministic recommendations with measurement.
The next milestone is pilot hardening, production adapters and web integration; no Phase 2 scope is implied.

Operational release, monitoring, backup/restore, provider handoff and staging performance procedures are in
[`docs/OPERATIONS_RUNBOOK.md`](docs/OPERATIONS_RUNBOOK.md). The API exposes Prometheus-format operational
metrics at `GET /metrics`; keep this endpoint private outside local development.
