# Backend operations runbook

Status: pilot-ready baseline, 2026-10-07. Production provider credentials are intentionally not stored in this repository.

## Release gate

Every change to `main` must pass `.github/workflows/ci.yml`: format, vet, unit tests, PostgreSQL/Redis
integration tests, migration replay, D-24 load test, build, container build and the web lint/typecheck/build baseline.
Apply `migrate` as a serialized release job before starting the new API image. Never run multiple migration
jobs concurrently. The API does not auto-migrate.

Production must set:

- `APP_ENV=production`;
- an HTTPS `PUBLIC_BASE_URL` without a path;
- PostgreSQL TLS (`sslmode=require`, `verify-ca`, or `verify-full`);
- an independent random `IDENTITY_TOKEN_SECRET` from the deployment secret manager;
- private network endpoints for PostgreSQL, Redis and `/metrics` scraping;
- `EMAIL_DELIVERY=smtp`, `SMTP_HOST`, `SMTP_PORT` (default 587), `EMAIL_FROM`, and `SMTP_USERNAME`/`SMTP_PASSWORD`
  from the secret manager. The relay must offer STARTTLS; production refuses to send over plaintext;
- an HTTPS `WEB_BASE_URL` (the web origin used in verification, reset and notification links);
- `TRUSTED_PROXY_CIDRS`: the CIDR ranges of the TCP peers allowed to set `X-Forwarded-For` (ADR-019). When it is
  missing, every client behind a proxy shares one rate-limit source, so after 10 sign-ups in an hour registration
  returns 429 for everyone; the API logs a startup warning in production but still starts. In the BFF topology the
  API's trusted peer is the Next.js server: list its address range (plus any proxy whose address appears in the
  forwarded chain) and have the BFF forward the browser's address in `X-Forwarded-For`.

The process rejects obvious production placeholders, plaintext public origins, `sslmode=disable`, a missing
`EMAIL_DELIVERY=smtp` and a non-HTTPS `WEB_BASE_URL`.

### SMTP delivery

Email is delivered at least once. If the outbox redelivers a message (crash after the relay accepted it, or a lease
expiring mid-send) the recipient can receive a duplicate. The `Message-ID` header is `<id@domain>`, where `domain` is
the domain of `EMAIL_FROM` and `id` is the outbox message ID for verification and reset mail or the notification ID
for notification mail. It is stable across retries of the same message, so mail clients and relays can deduplicate.
Never log SMTP credentials, tokens or message bodies.

- Only STARTTLS is supported. Implicit-TLS port 465 does not work; use the relay's submission port 587 with STARTTLS.
- There is no SMTP probe at startup. A wrong host, port or credential does not fail the start; it shows up as
  `outbox handler failed` warnings for topic `identity.email`, a rising `badminton_outbox_pending`, and after about
  an hour dead letters and `OutboxDeadMessages`. (`OutboxBacklogStale` measures from the next retry time, so it may not
  fire while messages are backing off.) Send one verification email after every deploy that changes SMTP settings and
  check it arrives.
- Verification and reset email is retried up to 20 attempts (about 58 minutes of backoff) before it is
  dead-lettered. Notification email is tried three times, about 1 and 10 minutes apart, then marked `ABANDONED` with
  one `notification email abandoned` warning carrying only the notification ID and attempt; the in-app
  notification is unaffected.
- A verification or reset message whose link has expired by the time it is sent (verification links last 24 hours,
  reset links 30 minutes) is completed without sending and logged once as `identity email skipped: link expired
  before delivery` with the message ID and kind. After an outage longer than 30 minutes, reset emails queued during it
  are dropped this way, and so are requeued dead letters: the user has to request a new reset.

## Health, metrics and alerts

- `GET /health`: process liveness only.
- `GET /ready`: PostgreSQL/Redis dependency readiness.
- `GET /metrics`: Prometheus counters, in-flight gauge and request-duration histogram. It contains no route,
  account, request body or other high-cardinality/PII labels.
- Import [alerts.yml](../infra/alerts.yml) into the chosen Prometheus-compatible alert manager.

`/metrics` also exposes `badminton_outbox_pending`, `badminton_outbox_dead` and
`badminton_outbox_oldest_pending_seconds`. `OutboxDeadMessages` fires when a message exhausted its attempts;
`OutboxBacklogStale` fires when the oldest due message waits over five minutes. See
[Dead letters](#dead-letters-inspect-requeue-discard) for what to do when a message is dead-lettered.

Keep `/ready` and `/metrics` private to the cluster or monitoring network. [alerts.yml](../infra/alerts.yml) ships
the API down, 5xx rate above 5% and p95 above one second for ten minutes alerts and the outbox alerts
`OutboxDeadMessages` and `OutboxBacklogStale`. Client disconnects are answered with 499 `request_cancelled` and do
not count as 5xx. Add PostgreSQL saturation and disk alerts in the selected hosting platform.

## Dead letters: inspect, requeue, discard

A message is dead-lettered after its last failed attempt; it keeps its row with `status='dead'`, `dead_at` and the
handler's last error (`last_error`, truncated to 500 bytes), and `badminton_outbox_dead` stays above zero until it is
requeued or discarded. Run these statements in a reviewed SQL session against the API database.

Inspect what failed and why. Treat `last_error` as sensitive: a relay rejection can quote the recipient address, so
do not paste it into tickets or chat.

```sql
SELECT topic, count(*) AS dead, min(dead_at) AS first_dead, max(dead_at) AS last_dead
FROM platform.outbox_messages WHERE status='dead' GROUP BY topic ORDER BY dead DESC;

SELECT id, topic, attempt_count, occurred_at, dead_at, last_error
FROM platform.outbox_messages WHERE status='dead' ORDER BY dead_at DESC LIMIT 50;
```

After fixing the cause (for example an SMTP credential), requeue one message:

```sql
UPDATE platform.outbox_messages SET status='pending', attempt_count=0, available_at=now(), dead_at=NULL WHERE id=$1 AND status='dead';
```

or every dead message of one topic:

```sql
UPDATE platform.outbox_messages SET status='pending', attempt_count=0, available_at=now(), dead_at=NULL WHERE topic=$1 AND status='dead';
```

Discard a dead message that can never succeed (an address the relay permanently rejects, an obligation that no
longer matters). Mark it processed instead of deleting it: the row keeps the `(topic, idempotency_key)` uniqueness
that stops the same obligation being enqueued again, and the 30-day purge removes it later.

```sql
UPDATE platform.outbox_messages SET status='processed', processed_at=now(), dead_at=NULL WHERE id=$1 AND status='dead';
```

A reset link expires 30 minutes and a verification link 24 hours after it was issued, so requeueing older
`identity.email` messages sends an expired link; discard them and let the user request a new one. Requeued
notification email past its `valid_until` is skipped by the handler and completes without sending.

## Backup and restore drill

Create a PostgreSQL custom-format backup from the local Compose database:

```powershell
./infra/scripts/backup-postgres.ps1 -OutputDirectory D:\Backups\BadmintonHub
```

Restore is destructive and requires an explicit switch:

```powershell
./infra/scripts/restore-postgres.ps1 `
  -BackupPath D:\Backups\BadmintonHub\badminton_hub-YYYYMMDDTHHMMSSZ.dump `
  -ConfirmDatabaseReset
```

For production, configure provider-managed encrypted backups, point-in-time recovery and retention before
launch. Run a restore drill into a separate database, verify migration manifest/checksums and execute the R3
E2E smoke journey. A backup is not accepted until a restore drill succeeds.

The existing local Docker volume may report migration checksum drift because it predates the finalized source
manifest. Preserve any needed development data with the backup script first. Recreating it with
`docker compose -f infra/compose.yaml down -v` deletes PostgreSQL and Redis volumes; only the operator may
authorize that action.

## Upgrading past the removal of payments

Migrations 21–23 (D-33) drop the payment tables, the deposit columns and the holds. An API built before
them stops working once they are applied, and the web and the API must be released together: the new API
refuses the money fields an older web sends. Do this once, in order:

1. Check that nothing blocks the upgrade. Every count must be 0; money records and payment cases need a
   retention decision first (D-24), and the migration refuses to run while they exist.

   ```sql
   SELECT (SELECT count(*) FROM payments.transfer_reports) AS transfer_reports,
          (SELECT count(*) FROM payments.receipts) AS receipts,
          (SELECT count(*) FROM payments.refunds) AS refunds,
          (SELECT count(*) FROM moderation.cases WHERE subject_type = 'PAYMENT') AS payment_cases;
   ```

2. Stop web traffic, leave the old API running, and wait until its outbox has nothing left that the new
   API no longer handles. Discard dead messages as described under "Dead letters" above.

   ```sql
   SELECT topic, status, count(*) FROM platform.outbox_messages
   WHERE status <> 'processed' AND (topic = 'matches.payment-required' OR topic LIKE 'payments.%')
   GROUP BY topic, status;
   ```

3. Stop the old API, repeat the check in step 1, and list the players whose place still waits for a deposit.
   They lose it ("Kèo không còn thu cọc") without a notification, and after the migration they can no longer
   be told apart, so keep the list and tell them.

   ```sql
   SELECT match_id, player_id FROM matches.participations WHERE status = 'AWAITING_PAYMENT';
   ```

   Then take a backup and run `migrate`.
4. Start the new API and the new web.

If step 3 stops with "payments holds money records" or "moderation still has cases about payments", no
payment data has been dropped and the old API can be started again; if only migration 21 went through, it
just refuses new reports about payments. If migration 22 went through and 23 failed, neither API works
fully: fix the cause and run `migrate` again, or restore the backup.

## Pilot venue list

The pilot's venues (D-31) come from `infra/data/hcm-pilot-venues.csv`, a reviewed table with one source
link per row. Load it with `cmd/import-venues` (`src/backend/README.md`): run it once without `-apply`
and read the report, then with `-apply`. The account in `IMPORT_ACCOUNT_ID` must be an Admin; the first
one is made with `cmd/bootstrap-admin`, which works only while no account holds any permission.

- Rows marked `no` lack opening hours or coordinates that could be checked against the address, or carry a
  doubt written in `notes`. Complete the row, set `load` to `yes`, and load the file again: venues already
  in the catalogue are kept as they are.
- Prices in the table were read from round-up articles, not confirmed with the venues, and are stored with
  the source `LISTING`. Change the source in the admin console when a venue confirms its price.
- Most coordinates are a point on the right street in the right ward, not the venue's door. Nothing in the
  product measures distance or draws a map yet; pin each venue before either ships.
- Keep the pilot database away from end-to-end runs. A local Playwright run registers test accounts and
  venues through the API it is pointed at, and its setup claims the one-time admin bootstrap if no Admin
  exists yet. Point it at an API on a separate database.

## Provider handoff

The domain already depends on ports rather than vendor SDKs:

- Identity and Notifications use their `EmailSender` contracts.
- Moderation stores an evidence reference; `platform/blob.Store` is the object-storage port.
- `platform/geocoding.Provider` is reserved for a deliberately approved distance-search increment. The current
  MVP remains area-based.

Blob and geocoding default adapters fail closed. Select providers, create least-privilege service identities,
configure lifecycle/retention and inject credentials through the deployment secret manager. Do not add API keys
to `.env.example`, GitHub variables visible to builds, logs or analytics.

## Staging performance validation

Run against an isolated PostgreSQL role with `CREATEDB`:

```powershell
cd src/backend
$env:TEST_DATABASE_URL="postgres://.../postgres?sslmode=require"
go test -tags=integration ./cmd/api -run TestD24RecommendationPilotLoad -count=1 -v
```

The harness creates 500 accounts, 10,000 historical matches and 1,000 active candidates, warms 50 concurrent
users, then requires recommendation p95 below one second. Record image digest, database size/class, region,
connection-pool settings, candidate p95 and end-to-end p95 with the release evidence.
