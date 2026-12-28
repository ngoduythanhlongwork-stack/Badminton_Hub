# Go backend

One Go module and one deployable API. Requires Go 1.26 or newer.
PostgreSQL uses pgxpool; Redis uses go-redis/v9. Dependencies are pinned in go.mod/go.sum.

## Local setup

From repository root, start the dedicated local infrastructure:

```powershell
docker compose -f infra/compose.yaml up -d --wait
cd src/backend
$env:DATABASE_URL="postgres://badminton_hub:local_only_change_me@localhost:54320/badminton_hub?sslmode=disable"
$env:REDIS_URL="redis://localhost:6379/0"
$env:IDENTITY_TOKEN_SECRET="local_only_change_me_identity_token_secret_32_bytes"
go run ./cmd/api
```

Apply migrations before starting a new API version:

```powershell
go run ./cmd/migrate
```

The migration command is intentionally separate from API startup so deploys can serialize and
observe schema changes before new code serves traffic. Migrations are forward-only and checksum
protected. Recover a failed production rollout with a reviewed corrective migration or database
restore; never edit an applied migration.

The binary reads process environment, not .env files automatically. The root
.env.example documents settings. Never commit actual deployment credentials.

| Setting | Meaning |
| --- | --- |
| HTTP_ADDR | Listen address; default 127.0.0.1:5080 |
| DATABASE_URL | Required PostgreSQL URL |
| TEST_DATABASE_URL | Integration-test admin URL; role must have CREATEDB |
| REDIS_URL | Required redis:// or rediss:// URL; supports credentials and database index |
| IDENTITY_TOKEN_SECRET | Required 32+ byte secret used to derive one-time email tokens without storing bearer values |
| DEPENDENCY_TIMEOUT | Startup ping/readiness timeout; default 2s, greater than 0 and at most 30s |

Local Compose binds PostgreSQL/Redis to loopback and preserves named data volumes.
Use PostgreSQL sslmode=verify-full and Redis rediss:// for TLS deployments.
The local example uses disabled PostgreSQL TLS and a development-only password.

## Lifecycle and health

- GET /: service metadata.
- GET /health: process liveness; never queries dependencies.
- GET /ready: PostgreSQL and Redis checks within one shared timeout.
  PostgreSQL failure gives HTTP 503/unavailable; Redis-only failure gives
  HTTP 200/degraded; both available gives HTTP 200/ok.
- PostgreSQL must respond before API startup. Redis outage emits a warning but
  allows startup because Redis is disposable acceleration.
- Pools are reused across requests and closed after HTTP shutdown.
- The PostgreSQL outbox worker starts with the API and stops during graceful shutdown. Apply
  migrations first; Redis is never used as the durable job source.
- Driver errors/connection strings are not exposed in health responses or startup logs.
- HTTP timeouts and bounded graceful shutdown are configured.
- Use a TLS reverse proxy for production HTTPS.

Redis recovery is checked on subsequent readiness calls; clients remain reusable.
Future cache consumers must tolerate Redis errors and preserve correctness in PostgreSQL.

## Verification

From this directory:

```powershell
go fmt ./...
go vet ./...
go test ./...
go build ./...
go test -tags=integration ./... -count=1
```

Connection integration tests require explicit `DATABASE_URL` and `REDIS_URL`. Migration and outbox
tests require `TEST_DATABASE_URL`; they create and drop a unique database for each test, and leave
the configured database untouched.
Unit tests require no running services and cover readiness failures/deadlines,
liveness independence and invalid configuration.

## R3 API and operator bootstrap

Business routes live under `/api/v1`: authentication and recovery, owner onboarding,
public player projection, organizer review, venue management/discovery, match draft/publish/search,
free/paid instant or approval join, payment ledger, cancellation/refund, notification inbox,
attendance/review, My Activity, Host participant list, match room, moderation, recommendation and measurement.
Commands that may duplicate effects require `Idempotency-Key`.

Post-R3 hardening adds Admin review correction backed by a decided Moderation case, one appeal within
seven days by the reporter/target, correction-aware trust revisions, whitelisted interaction events,
funnel reporting and retention cleanup. Apply migrations 14–15 before deploying these routes.
Pilot hardening adds migration 16 (`identity.action_attempts`, the forgot-password and registration
rate limits) and migration 17 (outbox dead-lettering). The current binary requires both: run
`go run ./cmd/migrate` before starting it.

Paid matches keep participation, hold and money states independent. A Player transfer report does
not confirm receipt or joining. Hosts acknowledge actual receipts; Matches then rechecks the live
hold, capacity and schedule. Payment instructions/evidence are returned only to the payer, payee or
an authorized future case workflow. Refunds remain open until the Player confirms or disputes them.

The API maintenance loop runs every minute. It expires holds, completes matches after `end+24h`, marks
unresolved attendance as `UNKNOWN`, marks 48-hour refunds overdue, dispatches due 24h/2h reminders,
applies analytics retention, purges processed outbox messages older than 30 days, deletes
`identity.action_attempts` rows older than 48 hours (the longest rate-limit window is 24 hours) and
`identity.login_failures` rows older than 24 hours (the lockout window is 15 minutes).
PostgreSQL remains authoritative when Redis is unavailable.

Operational telemetry is available at `GET /metrics` in Prometheus text format. It intentionally omits route,
account and payload labels. Production configuration rejects disabled PostgreSQL TLS, an HTTP public origin and
known development secret placeholders. See `docs/OPERATIONS_RUNBOOK.md` for release, backup/restore, alert and
staging benchmark procedures.

Verification/reset delivery uses the PostgreSQL outbox. The database stores only token hashes and
non-secret delivery metadata; the worker derives the bearer from `IDENTITY_TOKEN_SECRET` only while
calling the email adapter.

Email delivery is chosen by `EMAIL_DELIVERY` (ADR-020). `capture`, the default outside production,
keeps identity and notification email in memory for tests. `smtp` sends through the stdlib SMTP
adapter configured by `SMTP_HOST`, `SMTP_PORT` (default 587, STARTTLS), `SMTP_USERNAME`,
`SMTP_PASSWORD` and `EMAIL_FROM`; links in the mail are built from `WEB_BASE_URL`. Locally, point it at
Mailpit from `infra/compose.yaml` (`SMTP_HOST=localhost`, `SMTP_PORT=1025`, inbox
`http://localhost:8025`). With `APP_ENV=production` the API refuses to start unless
`EMAIL_DELIVERY=smtp`, `SMTP_HOST`, `EMAIL_FROM` and an HTTPS `WEB_BASE_URL` are set, and the
adapter refuses to send unless the relay offers STARTTLS. A failed verification or reset email is
retried by the outbox worker (up to 20 attempts, about 58 minutes) before it is dead-lettered; a
notification email is tried three times, about 1 and 10 minutes apart, and then abandoned without
affecting the in-app notification. See `docs/OPERATIONS_RUNBOOK.md`.

After the first account is verified, an operator can grant the initial audited Admin permissions
exactly once:

```powershell
$env:ADMIN_ACCOUNT_ID="<verified-account-id>"
$env:ADMIN_BOOTSTRAP_RATIONALE="Initial pilot operator"
go run ./cmd/bootstrap-admin
```

`cmd/import-venues` loads a reviewed venue list (D-31) and publishes each venue. It works through the
venue service as the account in `IMPORT_ACCOUNT_ID`, which needs the global venue management
permission, and writes nothing unless `-apply` is given:

```powershell
$env:IMPORT_ACCOUNT_ID="<admin-account-id>"
go run ./cmd/import-venues ../../infra/data/hcm-pilot-venues.csv          # rehearsal: reports only
go run ./cmd/import-venues -apply ../../infra/data/hcm-pilot-venues.csv   # creates and publishes
```

Only rows whose `load` column says `yes` are read; `no` or blank rows stay in the file for a reviewer
to complete. Every `yes` row must be publishable (address, area, coordinates, IANA time zone, opening
hours); one bad row refuses the whole file and every bad line is named. A venue that is already in the
catalogue with the same name and address, in any status, is kept as it is, so the same file can be
loaded again. Columns: `load`, `name`, `area`, `address`, `time_zone`, `latitude`, `longitude`,
`opening_hours` (spans separated by `;`), `courts` (a count, loaded as "Sân 1", "Sân 2", ...),
`price_amount` (đồng, blank for no price), `price_unit`, `price_source_kind`,
`price_source_reference`, `price_updated_at` (`YYYY-MM-DD`, the day the price was read). Other
columns are notes for the reviewer.

End-to-end tests cannot wait a day for a match to complete. `cmd/e2e-fixture` is test support only:
it refuses to run unless `E2E_FIXTURES=1`, and must only point at a disposable database.

```powershell
$env:E2E_FIXTURES="1"
go run ./cmd/e2e-fixture complete-match <match-id>
```

`complete-match` shifts the match (and its participations' copied schedule) so that it ended 25 hours
ago, keeping its duration, then runs the real `CompleteDueMatches` pass: checked-in players become
`COMPLETED`, joined ones `UNKNOWN`, and `matches.completed` is enqueued. It prints
`{"matchId":"…","status":"COMPLETED"}` on stdout, refuses `DRAFT` and `CANCELLED` matches, and is a
no-op on a match that is already completed. Record attendance first: the Host attendance window
(`end+24h`) is closed once the match has been moved.

## Layout and next step

- cmd/api: lifecycle and dependency composition.
- internal/config: environment configuration validation.
- internal/platform/connections: shared connection plumbing only.
- internal/platform/migrations: immutable deployment manifest and transactional runner.
- internal/platform/outbox: transactional enqueue and lease-based worker.
- internal/platform/testdb: database-per-test integration fixture.
- internal/httpapi: HTTP routing, liveness and readiness.
- internal/modules/<module>: bounded business modules.

R3 is closed. The backend MVP loop is ready for pilot hardening and web integration. Do not add
Phase 2 community scope, gateway/court-booking behavior, or merge payment/refund state into participation.

Expose cross-module contracts from each module's root package. Put private code
under the module's own internal/ directory. Future modules own their SQL/migrations;
do not introduce a shared generic repository.

Each future module stores SQL below `internal/modules/<owner>/migrations`, exposes only root-level
contracts, and never queries another module's schema. Add its globally unique version to the
migration catalog; do not create a shared repository. Follow the
[backend implementation plan](../../docs/BACKEND_IMPLEMENTATION_PLAN.md) for vertical slices.
