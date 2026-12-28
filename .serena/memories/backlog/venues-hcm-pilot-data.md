# Venues — Ho Chi Minh City pilot list: follow-ups

State on 2026-12-28 (branch `data/hcm-pilot-venues`, not pushed when this was written). Decision: D-31 in `docs/specs/DECISIONS.md`. How to load and maintain: `docs/OPERATIONS_RUNBOOK.md` ("Pilot venue list"), `infra/data/README.md`, `src/backend/README.md`.

## What exists
- `infra/data/hcm-pilot-venues.csv`: 106 venues read from mia.vn's per-district round-up articles (dated 2026-04-22 to 2026-05-16). 62 rows are `load = yes`, 44 are `no`.
- `src/backend/cmd/import-venues`: loads `yes` rows through `venues.Service`, publishes them, skips venues already there (same name and address). Dry run unless `-apply`.
- Price source kind `LISTING` (article, not confirmed with the venue), also in the admin form's list (`src/web/lib/admin/commands.ts`).

## Waiting on the owner
- Review of the table, and the go-ahead to load. Nothing was loaded into the local database on 2026-12-28: after the cleanup it holds the owner's account and no venues.
- The owner's local account holds no permission. Loading needs an Admin: `cmd/bootstrap-admin` works once, only while no account holds any permission.
- Conventions proposed in D-31 and not yet confirmed: `area` = pre-July-2025 district names; price = low end of the article's range; which districts the pilot covers.

## Open work
- 44 rows cannot load: 16 lack hours and coordinates, 14 lack coordinates, 12 lack hours, 2 carry a doubt (Tinh Võ's hours look like a class timetable; "Câu Lạc Bộ Quần Vợt T78" is named as a tennis club). All 10 Tân Bình and all 6 Tân Phú rows are among them.
- No source article existed for Phú Nhuận, Quận 11, Quận 12, Bình Tân and the outer districts: no rows.
- 51 of the 62 loadable rows have street-in-ward coordinates only. Nothing uses coordinates yet (recommendations compare `area` by exact name; no map). Pin each venue before distance or a map ships; the map provider is still undecided (`internal/platform/geocoding` is `Disabled`).
- Prices, hours and court counts are unconfirmed. Court counts were parsed from prose.
- Names are as the articles title them; some carry a district for search ("Sân cầu lông quận 5 Lý Phong"). Rename in the table before loading, or in the admin console after: renaming a loaded venue in the table creates a second one.

## Traps
- A local Playwright run writes test accounts and venues into whatever database the API uses, and its global setup claims the one-time admin bootstrap (`e2e/support/global-setup.ts`). That is how the local database had filled with about 4,400 test accounts. Run E2E against a separate database. The landing spec alone runs clean with `E2E_API_URL` pointed at a closed port.
- First coordinate pass (no ward check) put venues in the wrong ward or even Củ Chi: same street names repeat across the city. Keep the ward check if the lookup is redone.
- Backup from before the cleanup: `.claude/.cache/db-backups/badminton_hub-before-cleanup-2026-12-28.dump` in the main checkout (git-ignored, pg_dump custom format; restore with `infra/scripts/restore-postgres.ps1`).
