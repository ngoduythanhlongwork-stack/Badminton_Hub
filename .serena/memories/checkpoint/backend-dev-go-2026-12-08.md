# Checkpoint: backend-dev-go — 2026-12-08

## What was done (for F8 paid-match screens; branch frontend/f8-payments; nothing committed)
- NEW `GET /api/v1/me/transfer-reports` (handler `listPayeeTransferReports`): reports where the caller is the obligation payee (Host). Query: status (default SUBMITTED), matchId (uuid), limit (default 50, 1..100). Bad input -> 400 `invalid_filter`. Newest first (created_at DESC, id DESC). Item = TransferReport + participationId, matchId, payerId, purpose, obligationAmountMinor, currency.
- Refund responses now carry `payerId`, `payeeId`, `role` (PAYER = caller is the player owed the refund; PAYEE = caller is the Host who must send it). Everywhere a Refund is rendered, including the ledger.
- BUG fix: a transfer report on a fee-only (no deposit) participation dead-lettered `payments.transfer-reported`. `matches.ErrNoHold` is new; `ExtendHold` returns it when the participation exists without a hold (ErrNotFound / ErrForbidden are kept for unknown / foreign participations); the cmd/api adapter swallows ErrNoHold like ErrHoldExpired.
- Match responses: optional `paymentInstruction` only for the match's Host (create, update draft, publish, update published, cancel, GET /matches/{id}); never on lists/recommendations or for guests/players.
- OpenAPI updated (PayeeTransferReport, PayeeTransferReportList, Refund fields, Match.paymentInstruction).

## Files changed (src/backend + docs/api/openapi.json only)
- internal/modules/payments/{payee_reports.go (new), refunds.go, refunds_test.go (new), payments_integration_test.go}
- internal/modules/matches/{matches.go, postgres.go, postgres_integration_test.go}
- internal/httpapi/{r1.go, r2.go, match_response_test.go (new)}
- cmd/api/{r1.go, r1_test.go, r2_integration_test.go, malformed_input_integration_test.go}

## Current state
- gofmt clean; go vet (with and without the integration tag), go build, go test ./... pass; integration tests for payments, matches, httpapi and cmd pass.

## Next steps / risks
- The payee list query has no index that starts with payee_id (obligations index is payer_id,payee_id,...). Fine for the pilot; add `obligations(payee_id, match_id)` if it gets slow.
- Web must regenerate `lib/api/schema.d.ts` (`npm run api:types`).
