# Architecture Decisions

This file is the initial decision log. Decisions marked **Accepted** govern implementation; unresolved choices are explicit to prevent accidental coupling.

## ADR-001 — Modular monolith first

Status: **Accepted**

Use one Go deployable with strongly bounded modules. This minimizes operational complexity during product discovery while preserving seams for later extraction. A module owns its domain model, application workflows, persistence mapping, and public contracts.

Initial modules:

- Identity
- Players
- Venues
- Matches
- Payments
- Notifications
- Communication
- Recommendations
- Moderation

Do not split into microservices based on anticipated scale. Extraction requires measured load, independent deployment needs, or clear team ownership.

## ADR-002 — Platform baseline

Status: **Accepted**

- Backend: Go 1.26+ with standard-library HTTP routing (see ADR-011).
- Web: Next.js 16 App Router with TypeScript, mobile-first PWA.
- Primary database: PostgreSQL.
- Cache/ephemeral coordination: Redis.
- Local infrastructure: Docker Compose.

Install Go to run backend verification. Node.js must satisfy Next.js 16's minimum requirement.

## ADR-003 — Data ownership and integration

Status: **Accepted**

Start with one PostgreSQL database and separate schemas per module. Modules do not query another module's tables. Cross-module reads use explicit contracts/read models; state changes publish in-process domain/application events. Use an outbox when delivery must survive a process failure.

Avoid a generic shared domain library. Building blocks may contain only technical primitives with broad, stable meaning.

## ADR-004 — PostgreSQL is authoritative; Redis is disposable

Status: **Accepted**

Redis may serve cache, rate limiting, short-lived locks, or transient coordination. Correctness must survive Redis loss. Never make Redis the only record of a join, payment, attendance, rating, or notification obligation.

## ADR-005 — Concurrency and idempotency are domain requirements

Status: **Accepted**

Match joins, capacity changes, payment callbacks, cancellations, and refunds require idempotency keys and database-level concurrency protection. Application-only “check then write” logic is insufficient.

Use optimistic concurrency and/or transactional constraints appropriate to the final persistence design. Add integration tests that race competing joins.

## ADR-006 — Recommendation V1 is deterministic and explainable

Status: **Accepted**

Apply hard constraints, then weighted scoring for skill, distance, schedule, preferences, and reliability. Persist/configure scoring versions and return reason codes. An LLM may parse natural language to a validated DTO but may not access the database directly or decide authorization/eligibility.

## ADR-007 — Permission-based authorization

Status: **Accepted**

Use explicit permission policies in Go application services and HTTP middleware. Player and Host are contextual capabilities; Host derives from match ownership. Admin and Court Manager permissions are scoped and auditable.

## ADR-008 — Time, money, and location

Status: **Accepted**

- Store event instants in UTC and retain venue IANA time zone.
- Store money as integer minor units plus ISO currency code.
- Store geographic coordinates using PostgreSQL/PostGIS when distance queries enter implementation; do not calculate large candidate sets in application memory.

## ADR-009 — PWA integrity boundaries

Status: **Accepted**

Cache only safe, non-authoritative experiences. Join, payment, cancellation, capacity, and check-in always require server confirmation. The UI must clearly distinguish queued/offline input from confirmed state.

## ADR-010 — Observability and auditability from the first slice

Status: **Accepted**

Use structured logs, correlation/trace identifiers, health checks, metrics for primary journeys, and durable audit events for sensitive operations. Do not log credentials, tokens, payment secrets, exact unnecessary location, or private chat content.

## ADR-011 — Go backend foundation

Status: **Accepted — 2026-09-28, user-directed platform change**

Replace the initial ASP.NET Core/.NET skeleton with Go. This supersedes the
original backend language choices in ADR-001, ADR-002 and ADR-007. Product scope,
module ownership, PostgreSQL authority and Redis disposability remain unchanged.

Use one Go module under `src/backend`, one `cmd/api` executable, standard-library
`net/http` routing and `log/slog` structured logging. Wire dependencies explicitly
at the executable/HTTP composition boundary. Public module contracts live at
`internal/modules/<name>`; private implementations belong in each module's own
`internal/` packages so the compiler restricts cross-module imports.

The initial health endpoint checks process liveness only. Persistence adapters,
migrations, authentication, dependency readiness and product workflows are added
with tested vertical slices. Do not mistake this bootstrap for completion of Stage 0.
Use a TLS reverse proxy for production traffic.

## ADR-012 — Connection foundation before database design

Status: **Accepted — 2026-09-28**

Use pgxpool for PostgreSQL and go-redis/v9 for Redis. Versions and checksums are
recorded in go.mod/go.sum. Own clients in the executable and close them after HTTP
shutdown. Connection helpers are technical infrastructure, not shared repositories.
Future modules receive only the dependencies they need and own their SQL.

DATABASE_URL and REDIS_URL are required process environment variables. Use
rediss:// and PostgreSQL sslmode=verify-full for TLS-enabled deployments; the
sample credentials and disabled TLS are strictly for local Compose.

PostgreSQL is required at startup and for readiness. Redis is pinged on startup
but loss only produces a degraded state. GET /health is dependency-independent
liveness. GET /ready returns 503 for PostgreSQL failure and 200/degraded for Redis
failure. Checks have bounded deadlines and do not expose driver errors/credentials.

This step creates no business tables, ERD or migrations. Review the database
design next, then implement business slices.

## ADR-013 — Built-in Identity and delivery ports

Status: **Accepted — 2026-10-04**

The pilot uses a built-in Identity module rather than an external identity provider. Identity will
issue opaque access tokens valid for 15 minutes and rotating refresh-token families valid for at
most 30 days. Only cryptographic token hashes are stored. Refresh reuse revokes the token family.
The exact credential and session tables belong to Identity and are deferred to Slice 1.

Password hashing is behind an Identity-owned replaceable interface; the first adapter will use a
current memory-hard password hash with parameters recorded alongside the hash. Email delivery is
also a port. Development and tests use a local capture adapter; a production provider must be
selected and operationally verified before the pilot. Neither adapter may expose credentials or
tokens in logs. This ADR selects the direction and contract only; Slice 0 adds no auth behavior.

## ADR-014 — Versioned HTTP API contract

Status: **Accepted — 2026-10-04**

Business endpoints live under `/api/v1`. `/health` and `/ready` remain unversioned operational
endpoints. JSON failures use a stable envelope with `error.code`, a safe human-readable `message`,
`requestId`, and optional structured `details`. Error codes are API contract; internal/driver error
text is not. Every response carries `X-Request-ID`; a syntactically safe caller value is preserved
and an invalid or absent value is replaced. Request bodies are bounded before decoding, panics are
recovered, and access logs contain allowlisted request metadata only.

List endpoints will use a bounded `limit` plus opaque `cursor`; filters use explicit query fields.
Commands whose retry could duplicate an effect require `Idempotency-Key` and store the result at
the transaction boundary owned by their module. These endpoint-specific stores are added with the
owning slice, not as a generic repository in Slice 0.

Amendment — 2026-12-02: the machine-readable contract is [`docs/api/openapi.json`](api/openapi.json)
(OpenAPI 3.1, `/api/v1` routes only; health and metrics endpoints are not part of it). Each
operation's `operationId` equals the Go handler method name, and `ErrorBody.error.code` lists every
error code the HTTP layer can emit. `internal/httpapi/openapi_test.go` guards drift: it fails when a
registered route, an `operationId`, an error code or a `$ref` differs between the code and the file.
Web types are generated from this file, so change it in the same commit as the route or schema.

## ADR-015 — Module-owned forward SQL migrations

Status: **Accepted — 2026-10-04**

Use embedded, forward-only SQL migrations, one globally ordered manifest, and `cmd/migrate` as a
separate deployment step. Every migration declares an owner and its SQL lives under that module's
`migrations/` directory; platform owns only technical tables in schema `platform`. Business
modules own same-named PostgreSQL schemas. A PostgreSQL advisory lock serializes runners, each
migration is transactional, and applied checksums prevent silent history edits. Running `up`
again is a no-op.

Each module exposes its own migration slice. The executable composition root supplies those slices
to the runner, which merges them with platform migrations, validates metadata and rejects duplicate
global versions before touching PostgreSQL. Platform therefore never imports business modules.

Production recovery uses database backup/restore or a reviewed corrective forward migration;
automatic down migrations are avoided because destructive rollback is unsafe after application
writes. Integration tests create a database per test from `TEST_DATABASE_URL`; the role must have
`CREATEDB`. Tests never share business schemas or truncate another test's data.

## ADR-016 — PostgreSQL transactional outbox and in-process workers

Status: **Accepted — 2026-10-04**

Durable asynchronous work uses the PostgreSQL `platform.outbox_messages` table and workers in the
same deployable. Producers insert a message using the business `pgx.Tx`, so state and delivery
obligation commit atomically. `(topic, idempotency_key)` is unique. Workers claim bounded batches
with `FOR UPDATE SKIP LOCKED`, a lease token and expiry; completion/retry is conditional on that
lease. A crash may cause redelivery, so every handler must be idempotent using message ID or its
domain idempotency key. Redis and an external broker are not correctness dependencies. Email
handlers send through the SMTP adapter of ADR-020, so a redelivery may duplicate an email.

The API owns worker startup and cancellation and stops workers during graceful shutdown. Retry is
bounded exponential backoff. A handler call is cut off after `HandlerTimeout` (default 20s, always
shorter than the lease) and the worker re-stamps a message's lease immediately before running its
handler, so slow earlier handlers cannot expire the leases of later messages in the same batch. After
`MaxAttempts` failed deliveries (default 10) a message moves to the `dead` state with `dead_at` set
and stops being claimed, so a poison message cannot block others. Operators requeue it manually after
fixing the cause (see the runbook). Processed messages older than 30 days are purged by the
maintenance pass. `badminton_outbox_pending`, `badminton_outbox_dead` and
`badminton_outbox_oldest_pending_seconds` are exposed on `/metrics` and drive the `OutboxDeadMessages`
and `OutboxBacklogStale` alerts. Logs carry message ID, topic and attempt only, never payloads or
handler error text (ADR-010).

Note — 2026-12-02: the API constructs its worker with `MaxAttempts: 20`. The default backoff starts at
1 second, doubles and is capped at 5 minutes, so a message that keeps failing is retried after attempts
1–19: 511 seconds for attempts 1–9 plus 10 × 300 seconds, about 58.5 minutes (plus poll interval and
handler time) before it is dead-lettered. This covers a relay outage or an SMTP credential fixed after
the first deploy. A handler may lengthen one retry by returning `outbox.RetryAfter(err, delay)`; the
worker then waits the longer of that delay and its own backoff, and claiming, leases, attempt counting
and dead-lettering are unchanged. Notification email uses it to space its three attempts about 1 and
10 minutes apart (ADR-017).

## ADR-017 — Independent paid-join lifecycles and transactional notification

Status: **Accepted — 2026-10-05; the payment and hold parts are superseded by ADR-025 (2026-12-28).
The notification part stands.**

Matches owns participation, capacity, schedule and time-bounded holds. Payments owns fee snapshots,
transfer reports, Host receipts and refund obligations. A transfer report never changes participation;
after an acknowledged deposit, Matches rechecks the hold, match, capacity and schedule. Late money is
retained by Payments and creates a refund obligation without restoring a slot. Cross-module effects use
idempotent outbox events and explicit root-package contracts; neither module reads the other's schema.

Notifications persists one obligation per source event/version, recipient, channel and purpose. In-app
and email delivery state remain separate from business state. Email delivery is abandoned after three
failed attempts, while the underlying join/payment/cancellation remains committed. The API also owns a
PostgreSQL-backed maintenance loop for hold expiry, 48-hour refund overdue marking and due reminder
dispatch. Redis is not involved in these correctness decisions.

## ADR-018 — Versioned trust signals and owner-controlled recommendation inputs

Status: **Accepted — 2026-10-06**

Matches owns attendance revisions and reviews. Every effective attendance or skill-feedback outcome
is published with its source ID and monotonically increasing source revision. Players stores the
signal history, replaces the previously effective revision and recomputes reliability from at most
the latest 20 eligible participations. `UNKNOWN` has no reliability value and never becomes an
implicit no-show. Admin corrections retain the old revision and are safe under event redelivery.

Communication asks Matches for current room access on every read/send; it does not query Matches
tables. Recommendations receives candidate and profile projections through root-package contracts,
applies hard filters before the D-23 weighted scorer, persists scoring version/reasons and never
changes eligibility. Measurement consumes versioned outcomes and keeps a correction-aware current
projection alongside immutable analytics events. PostgreSQL remains authoritative for all four flows.

## ADR-019 — Trusted-proxy client IP and abuse limits for password reset and registration

Status: **Accepted — 2026-12-02** (limits pending PO confirmation; D-10 only covers resend and login)

ADR-011 requires a reverse proxy, so `RemoteAddr` is the proxy's address in production and every
caller would share one rate-limit bucket. The API trusts `X-Forwarded-For` only when the TCP peer
falls inside `TRUSTED_PROXY_CIDRS` (comma-separated CIDRs, empty by default, invalid values fail
startup). For a trusted peer it walks the header right to left and uses the first valid entry that is
not itself trusted; a malformed header or an all-trusted chain falls back to the peer address, and
an untrusted peer's header is ignored. Rate-limit source keys are the SHA-256 of that address.

Both endpoints record attempts in `identity.action_attempts` inside one transaction guarded by an
advisory lock on action, subject and source, so concurrent requests cannot exceed the limit.
`forgot-password` allows 5 attempts per 24 hours and at least 60 seconds apart for each
(normalized email, source) pair, and also counts unknown emails so the limit does not reveal which
accounts exist. `forgot-password` also allows at most 30 requests per hour per source across all
emails (pending product confirmation), so one source cannot spray reset mail at many addresses.
`register` allows 10 attempts per hour per source. Exceeding a limit returns HTTP 429
`rate_limited`. Redis is not involved; PostgreSQL stays authoritative.

Note — 2026-12-02: with `TRUSTED_PROXY_CIDRS` empty behind a proxy or the Next.js BFF (whose server
is then the API's TCP peer), every caller shares one source key: after 10 sign-ups in an hour
registration returns 429 for everyone, and the per-source forgot-password cap is shared too. The API
logs a startup warning when `APP_ENV=production` and the list is empty, but does not fail, because a
deployment with no proxy is legitimate. The maintenance loop deletes `identity.action_attempts` rows
older than 48 hours (the longest window is 24 hours), so the canonical emails they hold are not kept
indefinitely. For the same reason it deletes `identity.login_failures` rows older than 24 hours (the
lockout window is 15 minutes); failures against unknown emails are otherwise never cleared.

## ADR-020 — SMTP email delivery and production guard

Status: **Accepted — 2026-12-02**

The API previously always wired in-memory capture senders, so verification and reset emails were
never delivered. `platform/smtpmail` is a stdlib SMTP adapter (no new dependency) behind the existing
Identity and Notifications `EmailSender` ports; `cmd/api` owns two thin adapters that build the
Vietnamese subject/body and the frontend links `{WEB_BASE_URL}/verify-email?token=…`,
`{WEB_BASE_URL}/reset-password?token=…` and `{WEB_BASE_URL}{ActionPath}`. `smtp.SendMail` is not used
because it ignores `context`: the sender dials with the caller's context, applies the earlier of the
context deadline and `Timeout` to the connection, and closes it on cancellation, so a hung relay
releases the outbox worker. Subjects use RFC 2047 encoding and bodies are UTF-8 base64.

`EMAIL_DELIVERY` is `capture` (default outside production) or `smtp`. `smtp` requires `SMTP_HOST` and
`EMAIL_FROM`. `APP_ENV=production` requires `smtp`, an HTTPS `WEB_BASE_URL`, and STARTTLS on the relay
(`RequireTLS`), so a production deployment cannot start silently dropping mail. Local development uses
Mailpit from `infra/compose.yaml` (SMTP `localhost:1025`, inbox `http://localhost:8025`).

Delivery is at-least-once (ADR-016): a redelivered outbox message can send a duplicate. `Message-ID`
is `<id@domain>`, where `domain` is the domain of `EMAIL_FROM` and `id` is the outbox message ID for
identity mail or the notification ID for notification mail, so a redelivery of the same message
carries the same header and duplicates are recognisable. Credentials, tokens and message bodies are
never logged (ADR-010).

## ADR-021 — Next.js web as a BFF with iron-session

Status: **Accepted — 2026-12-04**

The web app (`src/web`, Next.js 16 App Router) is a backend-for-frontend. The browser never calls the
Go API and never holds an access or refresh token: tokens live in an encrypted, `httpOnly`, `SameSite`
cookie sealed by iron-session, and only the Next server calls the API with `Authorization: Bearer`.
Reads run in Server Components; writes run in Server Actions that send an `Idempotency-Key` generated
once per user intent and reused on retry. `API_BASE_URL` is a server-only variable;
`NEXT_PUBLIC_API_BASE_URL` is not used.

Why:
- JavaScript cannot read the tokens, so an XSS bug cannot exfiltrate a session.
- The API keeps Bearer authentication and needs no CORS policy and no cookie handling of its own.
- ADR-009 still holds: join, payment, cancellation and check-in show as done only after the server
  confirms; no optimistic updates for them.

Constraints:
- The pilot runs **one** web instance. Refresh de-duplication (one refresh per expired token, because
  the API revokes the whole session family when a refresh token is reused) is kept in process memory;
  a second instance needs a shared lock first.
- The web server sits behind a reverse proxy that overwrites `X-Forwarded-For`, and the API lists the
  web server in `TRUSTED_PROXY_CIDRS` (ADR-019).
- Light theme only for the pilot; tokens are named by role so a dark theme can be added. Tokens are
  documented in `DESIGN.md`. One icon family: `lucide-react`; no emoji in the UI.

Dependencies added in F1 and why:
- `next` 16.5 (from 16.0.0): CVE-2025-66478; `npm audit` is clean.
- `tailwindcss` 4 + `@tailwindcss/postcss`: styling through theme tokens.
- `shadcn` (CLI and its `tailwind.css`), `@base-ui/react`, `class-variance-authority`, `cn`,
  `tw-animate-css`: shadcn/ui primitives (style `base-nova`) composed instead of hand-written ones.
- `lucide-react`: the single icon family.
- `vitest`: unit tests (`npm run test`).
- `@playwright/test`, `@axe-core/playwright`: E2E and WCAG 2.2 AA scans (`npm run e2e`).

Dependencies added in F2 and why:
- `iron-session` 9: seals the session cookie `bh_session` (30 days). `SESSION_SECRET` (at least 32
  characters) is required; the server refuses to start without it (`instrumentation.ts`).
- `openapi-typescript` + `openapi-fetch`: `lib/api/schema.d.ts` is generated from
  `docs/api/openapi.json` by `npm run api:types`, never hand-written; CI fails when it is stale.
- `server-only`: a build error if a server module (session, API client) is imported by a Client Component.
- `@testing-library/react`, `jsdom`: unit tests for client hooks.

How F2 applies it:
- `proxy.ts` refreshes the access token when it has under 60 s left and writes the new cookie on the
  response and on the forwarded request, so Server Components in that same request see it. A rejected
  refresh (4xx except 408/429) ends the session; an unreachable API keeps it. Pages outside the public
  list redirect to `/login?next=…` without a session.
- On the one optional-auth operation (`GET /api/v1/matches/{matchID}`) a stale token gets 401; the
  client retries once as a guest so the public page still renders.

Planned later under this decision: TanStack Query 5, only for polling and infinite scroll.

## ADR-022 — Video movement analysis runs in the browser

Status: **Accepted for the experiment — 2026-12-24** (PRD D-28)

"Phân tích video" reads a match clip entirely on the player's device. Nothing about it reaches the Go
API: there is no upload endpoint, no object storage, no worker and no new table.

How it works (`src/web/lib/analysis`):
- The player marks the court's four outer corners on one frame. From them a homography maps a point
  on the floor in the picture to metres on a 6.1 × 13.4 m court. This holds only for points on the
  floor, so a player's position is the bottom centre of their box (their feet).
- People are found with YOLOX-tiny (Megvii, Apache-2.0, 416 × 416, about 20 MB) run by ONNX Runtime
  Web (MIT) on WebAssembly, single-threaded, so the site needs no cross-origin isolation headers. The
  clip is sampled five times a second; at most the first 10 minutes are read.
- Each side of the net keeps one (singles) or two (doubles) tracks, since players never cross the net.
  Detections are matched to tracks by distance with shirt colour as a tie-break; short gaps are bridged.
  A track starts from people inside the lines, so someone sitting beside the court is not taken for a
  player; a bystander who stays within a metre of the lines can still be followed while a player is hidden.
- Measurements and remarks are computed from the tracks by fixed rules each time a result is opened.
  No language model is involved, so the same clip always gives the same remarks (Rule 5).
- Results are kept in the browser's IndexedDB, keyed by account id. Only the tracks are stored, never
  the video or any frame of it.

Why in the browser:
- A match video shows other people. Keeping it on the device avoids storing personal data about
  players who never agreed to it, and avoids a retention and deletion policy for video.
- The pilot has no object storage, no GPU and no job runner for long tasks (open decision 4). A server
  pipeline would add all three for an experiment.
- It costs nothing per analysis, and it can be tried today.

What this costs:
- Results do not follow the account to another browser or device, and clearing site data removes them.
- The app shows an account only its own results, but they stay in the browser after logout. On a
  shared computer the next person could read them with the browser's developer tools (track positions,
  the clip's file name, the names typed for players; never any picture).
- Speed depends on the device: about real time on a desktop CPU (a 40-second 1080p clip took about
  50 seconds), slower on a phone.
- The first analysis downloads about 35 MB (model and runtime).
- One camera cannot place something that is off the floor, so the shuttle's path through the air is
  not drawn. Shots are drawn between the two players they join (ADR-023).
- Positions beyond the net are less exact: against a synchronized top view, the near half was within
  0.1 m across and 0.1–0.6 m in depth, the far half up to about 1 m in depth, because feet there are
  seen through the net and one pixel covers more floor.

Model and runtime files are not committed. `src/web/scripts/analysis-assets.mjs` (run before `dev`
and `build`) copies the runtime from `node_modules` to `public/ort/` and downloads the model to
`public/models/`, checking its SHA-256. If the download fails the build still succeeds and the
feature tells the player the detector is unavailable. Ultralytics YOLO models were not used: their
AGPL-3.0 licence does not fit this product.

Revisit when the experiment is judged: saving results to the account, attaching an analysis to a
completed match, and automatic court detection each need a new decision.

## ADR-023 - Shots are read from frame differences and drawn between players

Status: Accepted for the experiment (2026-12-24, D-29). Extends ADR-022.

Decision:
- After the players are found, the clip is played through once, muted, on the same video element.
  Each frame handed over (`requestVideoFrameCallback`; frames closer together than 0.025 s are
  skipped, so a 60 fps clip is read every other frame) is shrunk to 640 pixels wide and compared with
  the frame before and the frame after it: a small spot that is brighter than both is something small
  and white that moved, i.e. a shuttle candidate. Spots on a person's box (grown for arms and racket)
  are dropped, and so is a whole frame with more than 40 candidates left: that is not one shuttle.
- Candidates that line up at a steady speed over at least five frames are a flight. Flights are
  linked as the frames come, and what turns out not to be a flight is forgotten at once, so a
  ten-minute clip costs no pause at the end and no more memory than its flights. A flight is a
  shot only when it starts at one player and ends at a player across the net; who that is comes from
  the people boxes of the first pass. Everything else is discarded: flights first seen or lost in
  mid-air, flights that seem to stay on one side, racket swings, and the shorter of two flights at
  the same moment.
- A shot is stored as four numbers (start and end in seconds, hitter slot, receiver slot) in the
  same IndexedDB record. On the drawn court it is a straight dashed line from where the hitter stood
  to where the receiver stood, with a shuttle that moves along it.
- No second model is downloaded and nothing leaves the device.

Why this way:
- A learned shuttle tracker (TrackNet and its successors) reads three full frames per step and is far
  too slow for single-threaded WebAssembly; frame differencing costs under a millisecond a frame.
- From one camera the shuttle's height is unknown, so its position over the floor is too. The two
  players it travels between are on the floor, and their positions are already known.
- Dropping every doubtful flight costs recall, not trust: a drawn shot that never happened would be
  worse than a missing one.

What this costs:
- More than half the shots are missing. On three rallies checked against a synchronized top view
  (about 23 shots) 12 were read, 11 of them between the right sides and one doubtful; on three rallies
  of fast exchanges near the net almost none were read. A shuttle hidden by a player, leaving the
  frame or seen at one end only is not a shot here.
- A pass that read fewer than half of the frames it was offered (a device too slow even at quarter
  speed) stores no shots at all, and the result says shots were not read: "none found" would be a lie.
- Seen from behind, a far player often stands right above a near player's head in the picture, and
  the shuttle is then within reach of both. The nearer box in the picture gets it; a mistake there
  mostly turns a shot into a discarded same-side flight.
- Start and end times can be off by a few tenths of a second, and a partner standing close can be
  named instead of the real hitter or receiver.
- Reading takes one more pass of about the clip's length. Getting a 4K frame out of the graphics card
  whole took about 25 ms, so the frame is shrunk there first (`createImageBitmap` with a resize, about
  9 ms); if frames are still missed the clip is played at half speed, down to a quarter.
- Browsers without `requestVideoFrameCallback` skip the pass; the result then says shots were not read.
- No stroke types, landing points or remarks from shots: not enough of the shots are read to judge play.

Revisit when: a tracker that runs on WebGPU in real time is available, or two cameras are supported.

## ADR-024 — HUYỀN THOẠI SÂN CẦU as a separate static game package

Status: **Accepted — 2026-12-25**

The browser game HUYỀN THOẠI SÂN CẦU (D-30; named SÂN NHÀ until D-32) lives in `src/game`: TypeScript strict, Vite, Three.js
(`WebGLRenderer`). It builds to static files and is served on the web origin under
`/huyen-thoai-san-cau/`; its first address, `/san-nha`, redirects there.
It shares no code with `src/web` or `src/backend`, calls no API, needs no session and loads nothing
from another origin at run time.

Why:
- The landing page stays server-rendered and light; neither the game nor Three.js is in its bundle.
- A game loop, a physics step and WebGL have nothing in common with the BFF (ADR-021), and keeping
  them apart keeps tokens and session code out of reach of game code.
- `WebGLRenderer` is still the Three.js project's recommended renderer for WebGL 2 applications;
  device coverage matters more here than WebGPU features.

Constraints:
- The simulation (shuttle flight, movement, racket contact, rules, AI) is plain TypeScript with no
  Three.js import, stepped at a fixed rate, so it runs in unit tests without a browser.
- The player and the AI drive their characters through the same action interface.
- Art, animation and sound are generated in code; fonts and libraries are bundled and listed in
  `src/game/licences.txt`. No asset of unclear licence.
- The web build copies the game's build into `src/web/public/huyen-thoai-san-cau/` (not committed), so a
  production build must run from the repository root.

## ADR-025 — Payments removed; the Host's contact is match data

Status: **Accepted — 2026-12-28** (D-33). Implementation follows
[the plan](superpowers/plans/2026-12-28-remove-payments.md).

The Payments module, payment holds and every money state are removed, not hidden. Matches owns the fee
as plain information and one contact string per match.

- A join has one lifecycle, participation. A place is taken only by `JOINED`/`CHECKED_IN`; nothing
  expires, so the hold-expiry and refund-overdue maintenance steps go.
- Matches decides who may read the contact, in one function, and the HTTP layer only asks it. Lists,
  search, recommendations, events, notifications, logs and analytics never carry the contact.
- Migrations stay forward-only and their history is immutable: the `payments` package keeps its
  original migration and one that drops the schema, and nothing else. The drop refuses to run when any
  transfer report, receipt or refund exists, because D-24 required keeping such records for 5 years.
- Web screens stop using payments before the API drops it, so each merged step works on its own.

Rejected: a feature flag that hides the screens (it keeps the liability, the data and the code), and a
private chat before joining (general messaging is out of scope; a phone number is enough for the pilot).

## Open decisions

1. Production email relay/provider (the SMTP adapter and production guard are decided in ADR-020).
2. Online payment is out of the product (D-33, ADR-025); adding it later needs a new decision.
3. Map/geocoding provider and cost/privacy constraints.
4. Production hosting and object storage.
