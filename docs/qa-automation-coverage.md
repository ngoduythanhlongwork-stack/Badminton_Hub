# QA automation coverage

One row per automated scenario. Web specs live in `src/web/e2e/` (Playwright, JSDoc BDD header, no `.feature` files). Run with `npm run e2e` in `src/web`.

| Area | Spec | TC | Tag | Scenario | Viewports |
| --- | --- | --- | --- | --- | --- |
| Landing `/` | `e2e/landing.spec.ts` | TC1 | Positive | Exactly one h1 | 360, 768, 1280 |
| Landing `/` | `e2e/landing.spec.ts` | TC2 | Positive | "Tìm kèo" links to `/matches` | 360, 768, 1280 |
| Landing `/` | `e2e/landing.spec.ts` | TC3 | Positive | "Đăng ký" links to `/register` | 360, 768, 1280 |
| Landing `/` | `e2e/landing.spec.ts` | TC4 | Boundary | No horizontal scroll | 360, 768, 1280 |
| Landing `/` | `e2e/landing.spec.ts` | TC5 | Positive | No serious or critical axe violations (WCAG 2.2 AA) | 360, 768, 1280 |
| Auth | `e2e/auth.spec.ts` | TC1 | Positive | Register → link from Mailpit → verified → login → `/onboarding` (new player) with the account in the frame | 1280 |
| Auth | `e2e/auth.spec.ts` | TC2 | Negative | Wrong password: Vietnamese error, stays on `/login` | 1280 |
| Auth | `e2e/auth.spec.ts` | TC3 | Negative | `/login?next=https://evil.example` lands on `/matches` | 1280 |
| Auth | `e2e/auth.spec.ts` | TC4 | Positive | Reset link sets a new password; the old one fails | 1280 |
| Auth | `e2e/auth.spec.ts` | TC5 | Positive | After logout (from Cài đặt) `/activity` redirects to `/login?next=%2Factivity` | 1280 |
| Auth | `e2e/auth.spec.ts` | TC6 | Negative | Login before verifying offers "Gửi lại email xác minh", which sends a new link | 1280 |
| Auth | `e2e/auth.spec.ts` | TC7 | Boundary | 11-character password refused on the client, no request sent | 1280 |
| Auth | `e2e/auth.spec.ts` | TC8 | Negative | Unknown verification token offers the resend form | 1280 |
| Auth routes | `e2e/auth.spec.ts` | TC9 | Boundary | No horizontal scroll on each auth route and `/matches` | 360 |
| Auth routes | `e2e/auth.spec.ts` | TC10 | Positive | No serious or critical axe violations on each auth route and `/matches` | 360 |
| Onboarding | `e2e/onboarding.spec.ts` | TC1 | Positive | A new player completes the four steps and lands on `/matches` with a confirmation | 1280 |
| Onboarding | `e2e/onboarding.spec.ts` | TC2 | Positive | Reloading mid-way keeps the answers and resumes at the first unanswered step (PL-AC02) | 1280 |
| Onboarding | `e2e/onboarding.spec.ts` | TC3 | Negative | A date of birth under 18 is refused on the client with the reason, nothing sent (PL-AC01) | 1280 |
| Onboarding | `e2e/onboarding.spec.ts` | TC4 | Negative | Continuing with nothing chosen names each missing answer | 1280 |
| Onboarding | `e2e/onboarding.spec.ts` | TC5 | Positive | A player with a finished profile logs in to `/matches`, not onboarding | 1280 |
| Profile | `e2e/onboarding.spec.ts` | TC6 | Positive | Own public page shows the declared level and nothing private (D-09) | 1280 |
| Profile | `e2e/onboarding.spec.ts` | TC7 | Positive | Editing level and area after onboarding saves; date of birth stays fixed (D-10) | 1280 |
| Profile | `e2e/onboarding.spec.ts` | TC8 | Negative | Unknown or malformed player id shows "Không tìm thấy người chơi" | 1280 |
| Settings | `e2e/onboarding.spec.ts` | TC9 | Positive | Turning email reminders off survives a reload (restored afterwards) | 1280 |
| Settings | `e2e/onboarding.spec.ts` | TC10 | Positive | A blocked player is listed and can be unblocked | 1280 |
| F4 routes | `e2e/onboarding.spec.ts` | TC11 | Boundary | No horizontal scroll on every F4 page with a long Vietnamese name | 360 |
| F4 routes | `e2e/onboarding.spec.ts` | TC12 | Positive | No serious or critical axe violations on every F4 page and onboarding step | 360 |
| Discovery | `e2e/discovery.spec.ts` | TC1 | Positive | A guest sees a published match and opens its detail: time, venue, level, fee, Host and the court note | 1280 |
| Discovery | `e2e/discovery.spec.ts` | TC2 | Positive | The list is in start-time order, earliest first | 1280 |
| Discovery | `e2e/discovery.spec.ts` | TC3 | Positive | Filtering by area through "Bộ lọc" changes the URL (`area=`) and the results | 1280 |
| Discovery | `e2e/discovery.spec.ts` | TC4 | Boundary | 14 matches: scrolling loads the second page of 12; every match shows once, then "Đã hết kèo" | 1280 |
| Match detail | `e2e/discovery.spec.ts` | TC5 | Positive | A cancelled match still opens, reads "Đã hủy", and leaves the list | 1280 |
| Match detail | `e2e/discovery.spec.ts` | TC6 | Positive | Times are the venue's (Asia/Ho_Chi_Minh) with the browser in America/New_York | 1280 |
| Match detail | `e2e/discovery.spec.ts` | TC7 | Negative | Unknown or malformed match id shows "Không tìm thấy kèo" | 1280 |
| Recommendations | `e2e/discovery.spec.ts` | TC8 | Positive | A player with a finished profile sees "Gợi ý cho bạn" with reasons in plain words ("Cùng khu vực", never "gần") | 1280 |
| Recommendations | `e2e/discovery.spec.ts` | TC9 | Positive | Recommendations are hidden while a filter is set | 1280 |
| Venues | `e2e/discovery.spec.ts` | TC10 | Positive | A venue is listed under its area; its page links to that area's matches | 1280 |
| F5 routes | `e2e/discovery.spec.ts` | TC11 | Boundary | A 120-character Vietnamese title causes no horizontal scroll (list and detail) | 360 |
| F5 routes | `e2e/discovery.spec.ts` | TC12 | Positive | No serious or critical axe violations on `/matches`, a match, `/venues` and a venue | 360 |
| Discovery | `e2e/discovery.spec.ts` | TC13 | Positive | A signed-in player without a profile sees the prompt to finish it, not recommendations | 1280 |
| Join | `e2e/join.spec.ts` | TC1 | Positive | Join a free match: "Bạn đã tham gia" only after the server answers; listed under "Sắp tới" | 1280 |
| Join | `e2e/join.spec.ts` | TC2 | Boundary | Double-clicking "Tham gia" takes exactly one place (`occupied` 1 → 2, one Idempotency-Key) | 1280 |
| Join | `e2e/join.spec.ts` | TC3 | Negative | Two players race for the last place: one joins, the other sees "Kèo đã đủ người" | 1280 |
| Join | `e2e/join.spec.ts` | TC4 | Positive | A match the Host approves: "Xin tham gia" → "Đang chờ Host duyệt", listed under "Sắp tới" | 1280 |
| Join | `e2e/join.spec.ts` | TC5 | Negative | An instant match outside the player's level explains why; no button | 1280 |
| Join | `e2e/join.spec.ts` | TC6 | Positive | A paid match shows its fee and that web joining comes later; no button | 1280 |
| Join | `e2e/join.spec.ts` | TC7 | Positive | A guest gets "Đăng nhập để tham gia" and comes back to the match | 1280 |
| Cancel | `e2e/join.spec.ts` | TC8 | Positive | Cancel shows the 6-hour rule, takes a reason, frees the place; the match moves to "Lịch sử" | 1280 |
| Cancel | `e2e/join.spec.ts` | TC9 | Boundary | Under 6 hours before the start the panel warns of a late cancellation | 1280 |
| Cancel | `e2e/join.spec.ts` | TC10 | Negative | "Lý do khác" with no text is refused; the player stays in | 1280 |
| Notifications | `e2e/join.spec.ts` | TC11 | Positive | Joining raises the bell's unread count; opening the notification leads to the match and clears it | 1280 |
| Activity | `e2e/join.spec.ts` | TC12 | Positive | The Host finds their match under "Tôi tổ chức"; it opens its management page; tabs are URL links | 1280 |
| Activity | `e2e/join.spec.ts` | TC13 | Positive | A new player sees an empty state with the next step in every tab and on `/notifications` | 1280 |
| Activity | `e2e/join.spec.ts` | TC14 | Negative | A guest opening `/activity` or `/notifications` is sent to log in first | 1280 |
| F6 routes | `e2e/join.spec.ts` | TC15 | Boundary | No horizontal scroll: joined match with the cancel panel open, `/activity`, `/notifications`; header fits | 360 |
| F6 routes | `e2e/join.spec.ts` | TC16 | Positive | No serious or critical axe violations on the join panel, `/activity` and `/notifications` | 360 |
| Organizer | `e2e/host.spec.ts` | TC1 | Positive | A player without the right to publish is sent from `/matches/new` to `/profile/organizer`, applies, and sees the pending application | 1280 |
| Organizer | `e2e/host.spec.ts` | TC2 | Negative | An application without a reason is refused before it is sent | 1280 |
| Organizer | `e2e/host.spec.ts` | TC3 | Positive | A rejected application shows the Admin's reason and lets the player apply again | 1280 |
| Organizer | `e2e/host.spec.ts` | TC4 | Positive | An approved organizer gets "Tạo kèo", which opens the match form | 1280 |
| Authoring | `e2e/host.spec.ts` | TC5 | Positive | The Host picks a venue by area, fills the form and saves a draft: "Nháp", seen by nobody else | 1280 |
| Authoring | `e2e/host.spec.ts` | TC6 | Positive | The Host edits the draft and publishes it: it opens, the Host's own place counts, players find it | 1280 |
| Authoring | `e2e/host.spec.ts` | TC7 | Negative | An end before the start, or no court attestation, is refused and saves nothing | 1280 |
| Authoring | `e2e/host.spec.ts` | TC8 | Boundary | A published match keeps its details; capacity cannot drop below the places taken | 1280 |
| Managing | `e2e/host.spec.ts` | TC9 | Positive | From the match page to "Quản lý kèo"; approving a request puts the player in the match | 1280 |
| Managing | `e2e/host.spec.ts` | TC10 | Positive | Rejecting a request with a preset reason: the player reads that reason | 1280 |
| Managing | `e2e/host.spec.ts` | TC11 | Positive | Removing a joined player with the Host's own words: the row moves, the player reads them | 1280 |
| Managing | `e2e/host.spec.ts` | TC12 | Positive | Cancelling the match says who will be told, then the match shows "Đã hủy" and offers no actions | 1280 |
| Managing | `e2e/host.spec.ts` | TC13 | Negative | Another account cannot manage or edit the match (not found) | 1280 |
| Activity | `e2e/host.spec.ts` | TC14 | Positive | "Tôi tổ chức" offers "Tạo kèo" and labels a draft, which opens its management page | 1280 |
| F7 routes | `e2e/host.spec.ts` | TC15 | Boundary | No horizontal scroll: `/profile/organizer`, the match form, management with a reason panel open | 360 |
| F7 routes | `e2e/host.spec.ts` | TC16 | Positive | No serious or critical axe violations on those pages | 360 |

Shared helpers: `e2e/support/layout.ts` (`VIEWPORTS`, `expectNoHorizontalOverflow`), `e2e/support/a11y.ts` (`blockingA11yViolations`). Every later slice reuses them. `e2e/support/test.ts` (per-test `X-Forwarded-For`, changed from per-worker in F4; import `test` from here), `e2e/support/mailpit.ts` (`latestLink`) and `e2e/support/accounts.ts` (`createVerifiedAccount`, `uniqueEmail`) come from F3; F4 adds `createPlayer` (verified account with a finished profile) and `apiBlock`; specs that need the API are run in CI against a real API (see `src/web/README.md`).

F5 adds `e2e/support/global-setup.ts` (one admin per run, made with `cmd/bootstrap-admin`; workers log in as it from `seed.ts` and again every 10 minutes, since access tokens last 15) and `e2e/support/seed.ts` (`createHost`, `createVenue`, `createMatch`, `cancelMatch`, `createPlayerIn`, `uniqueArea`, `vietnamTime`). Discovery specs seed through the API and give each test an area of its own, so leftover data never changes what a test sees.

F6 adds `joinMode` and `depositMinor` to `createMatch` and `occupiedPlaces` to `seed.ts`, and `e2e/pages/ActivityPages.ts` (`ActivityPage`, `NotificationsPage`, `AppHeader`). Assertions right after a join or cancel wait up to 15 seconds: locally, ten workers hashing passwords at once kept the Next server busy long enough to pass the default 5.
