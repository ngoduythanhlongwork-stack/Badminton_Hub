# Checkpoint: backend-dev-go — 2026-12-08

## Session 1 (F8 paid-match screens; branch frontend/f8-payments; nothing committed)
- NEW `GET /api/v1/me/transfer-reports` (payee list); Refund responses carry payerId/payeeId/role; fixed fee-only transfer report dead-letter (`matches.ErrNoHold`); Host-only `paymentInstruction` on match responses; OpenAPI updated.
- Risk: no index starting with obligations.payee_id. Web must regenerate `lib/api/schema.d.ts`.

## Session 2 (san-dang-choi D-26 badges + D-27 avatar presets; branch frontend/san-dang-choi; nothing committed)
### What was done
- Avatar: `avatarUrl` only null or one of 8 `preset:*` codes (players/avatar.go, `ErrInvalidAvatar` -> 400 validation_failed with `error.details.field="avatarUrl"`). Non-preset stored values read as null (owner + public). `PublicPlayer.avatar` added.
- Badges: players/badges.go `ComputeBadges` (FIRST_MATCH 1, PRESENT_10 10, NEW_PARTNERS 10 distinct co-present others, STEADY_HOST 5 completed hosted); earnedAt = qualifying match end_at. Facts from matches/play_history.go (`Service.PlayHistory`; present = CHECKED_IN/COMPLETED, match not CANCELLED, end_at<=now). cmd/api/badges.go composes (case_subjects precedent).
- Migration 0019 players `badges_public boolean NOT NULL DEFAULT false`; `badgesPublic` on owner profile; request field optional, omitted/null = unchanged (exception to full-snapshot PUT).
- Routes: `GET /me/badges` (myBadges), `GET /players/{playerID}/badges` (publicPlayerBadges; earned only, empty unless opted in; 404/400 like publicPlayer). OpenAPI: Badge, BadgeList.
### Current state
- gofmt clean; vet/build/test pass; integration 233 PASS, 0 skip. Report: scratchpad backend-f10b-report.md.
### Next steps / risks
- Web: regenerate schema.d.ts; PublicPlayer.avatar and OwnerProfile.badgesPublic are new required fields.
- No index for participations by player_id with COMPLETED or matches by host_id; fine for pilot.
