# Backlog: backend follow-ups after pilot hardening (2026-12-02)

Source: task reviews and the whole-branch review of branch `worktree-backend-pilot-hardening` (61d132d..c964af7).
None blocks the merge. Delete an item when done; delete this file when empty.

## Worth doing before the pilot
- Funnel search -> detail (found in F11, 2026-12-09): the web sends one `searchSessionId` per search session and ends it after 30 minutes without activity (D-24, cookie `bh_search`). `Measurement.Funnel` still counts a detail only within 30 minutes of the session's first search, so a long, active session undercounts. Count a detail that shares the session id instead, and bump the metric version (GL07-BR02).
- Recommendation candidate window (found in F11, 2026-12-09): `matches.RecommendationCandidates` takes the first 1000 OPEN/FULL matches `ORDER BY start_at` before any scoring. Once more than 1000 open matches exist, a better match further ahead is never scored and the list fills with the earliest ones. Seen locally with 1285 open matches left by E2E runs (discovery TC8 and journey TC1 then fail; a fresh CI database does not). Pre-filter by hard constraints in SQL (level range, area or time window) or page through candidates before scoring. Not reached at pilot scale.
- Login answers 403 `account_unavailable` both for an unverified email and for a locked/suspended account, so the web cannot tell the user which one applies (F3 shows a combined message). Split into distinct codes (e.g. `email_not_verified` vs `account_unavailable`), update OpenAPI, then the web copy in `src/web/app/(auth)/actions.ts`.
- No endpoint to check a reset/verify token before submit; `/reset-password` only learns a token is bad after the user types a new password twice. Consider `GET /auth/reset-password/{token}` (or a HEAD-style validate) if the pilot shows friction.
- Outbox: one sequential worker for all topics — a hung SMTP relay delays `matches.cancelled` and the other match notices; give email its own worker or a topic filter in `claim`. Attempts are consumed at claim time.
- Outbox metrics: gauges disappear when the stats query fails (add an `absent()` alert); rows in `processing` with an expired lease are invisible to the backlog alert; `OutboxBacklogStale` measures from next retry time.
- Admin: `POST /admin/accounts/{id}/state` can move UNVERIFIED to ACTIVE with `email_verified_at` NULL, and can suspend the only other admin.
- 429 responses carry no `Retry-After`; limit errors are inconsistent (`invalid_filter` English vs `validation_failed` Vietnamese; some lists clamp silently, others reject).
- Recommendation area match (found in the F4 critique, 2026-12-04): `recommendations.go` (~159) compares the player's free-text `regularArea` to the venue area with `strings.EqualFold`, worth 25 points. "Q10", "Q.10" or "quan 10" never match "Quận 10". The web keeps free text + venue-area suggestions (user decision) and asks for the full district name; normalise on the backend (strip diacritics, expand "Q."/"Q" → "Quận", trim) or move to a district code.
- Host contact (D-33, PR 2 review, 2026-12-29): one email per request when a player asks and withdraws repeatedly; 500 after a successful create if the contact read fails; the contact purge waits on earlier maintenance steps; no prompt on published matches without a contact; no notice when a request is declined; tests missing for the purge call and the 429 mapping.
- Payments removal (PR 3 review, 2026-12-30): players whose held place migration 23 ended read "Bạn đã hủy tham gia kèo này"; an OPEN match filled by checked-in players keeps the label OPEN after the migration (joining is still refused); the Host cannot remove a checked-in player.
- Admin console follow-ups (F10, 2026-12-08):
  - Venue managers: `PUT /venues/{id}/managers/{managerID}` records no rationale, so the console does not offer it. Add a rationale + audit, then a UI. An assigned (VENUE-scoped) manager has no console of their own.
  - Account pages need `identity.account.manage`. A reviewer-only admin cannot open the applicant's account; consider a read-only `GET` for `identity.organizer.review`.
  - `/me/moderation/cases` filters by `reporter_id` / `target_actor_id` with `::text` compares and an EXISTS on `case_audit`. Add indexes (and compare uuids) before volume grows.
  - A suspended player gets only "Phiên đăng nhập đã kết thúc" and then the combined `account_unavailable` login error. No reason is given and there is no route to contest it (critique F15; ties to the login-code split above).
  - No account history endpoint, so state changes and revocations with their rationale are never shown again (critique F5).
  - `MyModerationCase` does not say who or what was reported, so a reporter's card cannot name it (critique F13).
- Reviews (F9): `hostRating` and `matchQuality` are required in `ReviewRequest` but nothing reads them; a Host who played cannot be marked present by the UI (the Host row is excluded), so a Host never reviews. Decide: make hostRating optional / drop it, or show it somewhere.
- Blocks (F9): a block stops joining each other's matches and filters recommendations only; `/matches` search and the match room still show the blocked person. Confirm that is the intended product rule.
- Room messages (F9): no rate limit on `POST /matches/{id}/room/messages` and no notification of new messages.
- Product confirmation still pending for limits in ADR-019: register 10/h per source, forgot-password 5/24h per email + 60 s gap + 30/h per source.

## Lower priority
- User-facing `idempotency_key_required` message is English in r1/r2/r3 (the web maps codes to Vietnamese copy).
- `Permissions` ignores account state; `/me/blocks` orders by first-ever block time.
- Venue manager with scope but no assignment gets 403 from `GET /admin/venues`; public venues list uses a raw-id cursor; `ManagedList` N+1.
- Moderation: status filter omits TRIAGED / WAITING_INFORMATION (never set by code); linked-case lookup error discarded (`moderation.go` ~145); `Decide` answers 409 before 403.
- Matches: blocked/level-mismatched join on a started match answers 403 instead of 409; `OptionalAuth` duplicates `RequireAuth` parsing.
- Keyset queries compare `id::text`, which prevents index use; no tie-timestamp tests for room/notification/match lists.
- OpenAPI: shared enums are duplicated inline instead of `$ref` (`GameFormat`, `PlayStyle`, `ReviewTag`, `RecommendationItem`).
- `writeDomainError` default branch logs raw error text and URL path (ADR-010 review); `ReadStats` scans the outbox on every `/metrics` scrape.
- SMTP adapter: `EHLO localhost`, base64 body not CRLF-canonical, no implicit-TLS (465), no startup probe, no typed permanent-failure error.
- Missing tests: multi-header / IPv6 `ClientIP` cases, HTTP 429 response, approve in IN_PROGRESS/CANCELLED, REOPENED → Assign.
- Repo hygiene: `.gitattributes` binary list is short. (The CLAUDE.md stack note now lives in the project profile above the scaffold markers.)
