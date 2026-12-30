# Badminton Hub web

Next.js 16 backend-for-frontend (ADR-021). The browser talks only to this server; this server talks to the Go API with the session's token. Node 22.

## Run locally

```bash
cp ../../.env.example .env.local   # keep API_BASE_URL and SESSION_SECRET; the rest is for the API
npm ci
npm run dev                         # http://localhost:3000
```

The server refuses to start without `SESSION_SECRET` (at least 32 characters) or with an `API_BASE_URL` that is not an http(s) URL.

## The HUYỀN THOẠI SÂN CẦU game at `/huyen-thoai-san-cau`

The browser game in `src/game` is a separate static build (D-30, ADR-024). `npm run dev` and `npm run build` first run `scripts/copy-game.mjs`, which builds the game when its sources are newer than the last build and copies it to `public/huyen-thoai-san-cau/` (not committed). `next.config.ts` rewrites `/huyen-thoai-san-cau` to its `index.html`, and `proxy.ts` lists it as a public path. The game's first address, `/san-nha`, redirects there permanently (D-32).

- The game's dependencies must be installed once: `npm ci` in `src/game`.
- `npm run dev` still starts when the game cannot be built; `/huyen-thoai-san-cau` then answers 404. `npm run build` stops instead. `SKIP_GAME=1` skips the game in both.
- No page of the app loads game code, and the game calls no API. `e2e/game.spec.ts` checks both.
- The landing page shows the 45-second product film under its first screen (`components/landing/product-film.tsx`): it starts silent when scrolled to, and "Bật tiếng" starts it again with sound. It is exported from the owner's Motion artifact, compressed, and committed with its poster in `public/media/`; its hall and schoolyard scenes are recorded from the game. It follows the same download, reduced-motion and reduced-data rules as the clip below.
- The landing page shows a 16-second silent clip of the game (the schoolyard, then the tournament hall) with a "Chơi nhanh" link under it (`components/landing/game-clip.tsx`). The clip and its poster are committed in `public/media/` and are recorded from the game itself: `npx playwright test record` in `src/game` makes them again. The clip is not downloaded until it is scrolled to, and does not start by itself for a visitor who asked for reduced motion or reduced data.

## Checks

```bash
npm run lint && npm run typecheck && npm run test && npm run build
npm run api:types   # regenerate lib/api/schema.d.ts after docs/api/openapi.json changes; CI fails if it is stale
```

## End-to-end tests

`npm run e2e` builds, starts the production server on port 3100 and runs Playwright. The auth specs drive the real API, so start it first, configured the way CI does:

```bash
docker compose -f ../../infra/compose.yaml up -d --wait     # PostgreSQL, Redis, Mailpit
cd ../backend
go run ./cmd/migrate
# with the variables from ../../.env.example, plus:
TRUSTED_PROXY_CIDRS=127.0.0.0/8 EMAIL_DELIVERY=smtp SMTP_HOST=localhost SMTP_PORT=1025 \
WEB_BASE_URL=http://localhost:3100 go run ./cmd/api
```

- Email lands in Mailpit (http://localhost:8025); `e2e/support/mailpit.ts` reads the verification and reset links from there.
- Each Playwright worker sends its own `X-Forwarded-For` (`e2e/support/test.ts`), so the API's per-source limits (10 registrations an hour) apply per worker and per run. The API trusts that header only from `TRUSTED_PROXY_CIDRS`.
- Every test registers a fresh `e2e-…@example.com` address, so the suite re-runs without cleanup.
- Point `E2E_API_URL` / `E2E_MAILPIT_URL` elsewhere if those services are not on localhost.
- The discovery spec seeds venues and matches as an admin. `e2e/support/global-setup.ts` registers `e2e-admin@example.com` once per database and grants it the admin role with `go run ./cmd/bootstrap-admin`, so the shell running Playwright needs the API's own `DATABASE_URL` and `IDENTITY_TOKEN_SECRET` (load `../../.env.example`, as CI's job env does). `cmd/bootstrap-admin` only works while no account holds a permission; if your local database already has another admin, set `E2E_ADMIN_EMAIL` and `E2E_ADMIN_PASSWORD` to it.
- `e2e/trust.spec.ts` needs a match that was played 24 hours ago. `completeMatch` in `e2e/support/seed.ts` runs `go run ./cmd/e2e-fixture complete-match <id>` (with `E2E_FIXTURES=1` and the same `DATABASE_URL`), which moves the match into the past and runs the API's own completion pass. Set `E2E_FIXTURE_BIN` to a prebuilt binary to skip the compile, as CI does. Never point it at a shared database.
- `e2e/spirit.spec.ts` (F10b) needs the same as `trust.spec.ts`: a presence counts towards a badge only once its match has ended, so TC9 and TC10 run `completeMatch`.
- `e2e/journey.spec.ts` (F11) runs the whole journey with two people and needs the same as `trust.spec.ts`. It also waits for `/api/bff/analytics` to answer 204, which it does only once the API has recorded the view.
- `e2e/admin.spec.ts` drives the Admin console as the E2E admin, which needs `identity.account.manage` as well as the two grants above (`cmd/bootstrap-admin` grants all three). The decision notification (TC12) comes from the API's outbox worker, so run the API itself, not just its handlers.

## Install and funnel analytics (F11)

- `app/manifest.ts` and the icons in `public/icons/` (192, 512 and a maskable 512) make the app installable; `app/icon.svg` and `app/apple-icon.png` are the tab and home-screen icons. There is no service worker, so no page a signed-in player saw is kept on the device. The one thing the app does keep in the browser is the video analysis results below.
- The web reports three funnel events, named in `docs/api/openapi.json` (`AnalyticsEventRequest`): `SearchSubmitted` when a signed-in player looks at a match list, `MatchDetailViewed` when they open a match that is not their own, and `JoinStarted` from the join action under its Idempotency-Key. Outcomes (joined, reviewed, attended) are recorded by the API itself.
- Views go through `POST /api/bff/analytics` from `components/analytics/track-view.tsx`, not a Server Action: the search-session cookie (`bh_search`, 30 minutes from the last activity, D-24) would make a Server Action re-render the page. A failed event is logged and never shown to the player.

## Video analysis (experimental, D-28 and D-29)

`/profile/analysis` reads a match clip in the browser and draws where each player moved (ADR-022) and the shots it could read, each as a line from the hitter to the receiver (ADR-023). Nothing is uploaded and the API is not involved.

- `npm run dev` and `npm run build` first run `scripts/analysis-assets.mjs` (also `npm run analysis:assets`). It copies the ONNX Runtime Web files from `node_modules` to `public/ort/` and downloads the YOLOX-tiny person detector (about 20 MB, Apache-2.0, checked by SHA-256) to `public/models/`. Both folders are git-ignored. Without network the script warns and the build still succeeds; the page then says the detector is unavailable.
- To try it: sign in, open "Phân tích video" from the profile, pick a clip filmed from a fixed camera behind one baseline with all four court corners in view, choose doubles or singles, drag the four yellow points onto the court's outer corners, and start. The clip is read twice: once stepping through it to find the players, then played through once (muted) to find the shuttle; keep the tab in view for both. Use Chrome, Edge or Safari for MP4 (H.264) clips; Playwright's bundled Chromium cannot decode H.264.
- Results are stored in IndexedDB (`badminton-hub-analysis`) and the app shows each account only its own. They stay after logout until the player deletes them or clears site data, and anyone using the same browser profile could read them with the browser's developer tools.
- `e2e/analysis.spec.ts` seeds results straight into IndexedDB (`e2e/support/analysis.ts`) and walks the marking step with `e2e/fixtures/court.webm`, a four-second drawing of a court made for the tests. It does not run the detector on real players or read shots from a real clip: that is checked by hand. Seeded results carry four shots so the shot list and the court's flight lines are covered.
