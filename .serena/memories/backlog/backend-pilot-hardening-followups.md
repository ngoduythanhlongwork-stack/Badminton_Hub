# Backlog: backend follow-ups after pilot hardening (2026-12-02)

Source: task reviews and the whole-branch review of branch `worktree-backend-pilot-hardening` (61d132d..c964af7).
None blocks the merge. Delete an item when done; delete this file when empty.

## Worth doing before the pilot
- In review, PR #2 (branch `backend/prepilot-identity-followups`): expired-link email skip, domain-literal/dot-less registration check, 24 h purge of `identity.login_failures`. Delete these three once PR #2 merges.
- Outbox: one sequential worker for all topics — a hung SMTP relay delays `matches.payment-required` / `matches.cancelled`; give email its own worker or a topic filter in `claim`. Attempts are consumed at claim time.
- Outbox metrics: gauges disappear when the stats query fails (add an `absent()` alert); rows in `processing` with an expired lease are invisible to the backlog alert; `OutboxBacklogStale` measures from next retry time.
- Admin: `POST /admin/accounts/{id}/state` can move UNVERIFIED to ACTIVE with `email_verified_at` NULL, and can suspend the only other admin.
- 429 responses carry no `Retry-After`; limit errors are inconsistent (`invalid_filter` English vs `validation_failed` Vietnamese; some lists clamp silently, others reject).
- Product confirmation still pending for limits in ADR-019: register 10/h per source, forgot-password 5/24h per email + 60 s gap + 30/h per source.

## Lower priority
- User-facing `idempotency_key_required` message is English in r1/r2/r3 (the web maps codes to Vietnamese copy).
- `Permissions` ignores account state; `/me/blocks` orders by first-ever block time.
- Venue manager with scope but no assignment gets 403 from `GET /admin/venues`; public venues list uses a raw-id cursor; `ManagedList` N+1.
- Moderation: status filter omits TRIAGED / WAITING_INFORMATION (never set by code); linked-case lookup error discarded (`moderation.go` ~145); `Decide` answers 409 before 403.
- Matches: blocked/level-mismatched join on a started match answers 403 instead of 409; `OptionalAuth` duplicates `RequireAuth` parsing.
- Keyset queries compare `id::text`, which prevents index use; no tie-timestamp tests for room/notification/match lists.
- OpenAPI: shared enums are duplicated inline instead of `$ref` (`HoldStatus`, `GameFormat`, `PlayStyle`, `ReviewTag`, `RecommendationItem`).
- `writeDomainError` default branch logs raw error text and URL path (ADR-010 review); `ReadStats` scans the outbox on every `/metrics` scrape.
- SMTP adapter: `EHLO localhost`, base64 body not CRLF-canonical, no implicit-TLS (465), no startup probe, no typed permanent-failure error.
- Missing tests: multi-header / IPv6 `ClientIP` cases, HTTP 429 response, approve in IN_PROGRESS/CANCELLED, REOPENED → Assign.
- Repo hygiene: `.gitattributes` binary list is short. (The CLAUDE.md stack note now lives in the project profile above the scaffold markers.)
