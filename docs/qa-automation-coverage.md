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
| Join | `e2e/join.spec.ts` | TC6 | Positive | A paid match without a deposit shows its fee and "trước giờ chơi" before the "Tham gia" button (F8) | 1280 |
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
| Paying | `e2e/paid.spec.ts` | TC1 | Positive | Joining a match with a deposit: fee and "Đặt cọc 30.000" first, then "Đang giữ chỗ đến" with the server's time; the payment page shows both amounts, the recipient and the instructions | 1280 |
| Paying | `e2e/paid.spec.ts` | TC2 | Positive | Reporting a transfer: the report reads "Chờ Host xác nhận" and, after a reload, the hold shows the server's extended time "… chờ Host xác nhận" | 1280 |
| Paying | `e2e/paid.spec.ts` | TC3 | Boundary | Double-clicking "Báo đã chuyển" records exactly one report (one Idempotency-Key) | 1280 |
| Paying | `e2e/paid.spec.ts` | TC4 | Negative | A report without a transaction reference is refused in the browser (aria-invalid, focus) and nothing reaches the API | 1280 |
| Paying | `e2e/paid.spec.ts` | TC5 | Positive | A fee without a deposit: "Bạn đã tham gia" at once, the fee due "trước giờ chơi", no hold; the Host's row reads "Đã báo chuyển 80.000" | 1280 |
| Confirming | `e2e/paid.spec.ts` | TC6 | Positive | The Host confirms the deposit in "Quản lý kèo" ("Đã nhận tiền" → amount → "Xác nhận đã nhận"): notice names the player, row reads "Đã nhận 30.000", participation JOINED; the player sees "Bạn đã tham gia", the 50.000 left and "Host đã nhận 30.000" | 1280 |
| Confirming | `e2e/paid.spec.ts` | TC7 | Positive | On `/payments` the Host opens "Đã nhận tiền" and records a smaller amount (20.000): the row leaves the list; the player sees "Host đã nhận 20.000" and "còn 10.000" | 1280 |
| Confirming | `e2e/paid.spec.ts` | TC8 | Negative | "Không thấy tiền" with the Host's own reason: the player reads "Host chưa thấy khoản này", the reason and "báo lại", then reports again | 1280 |
| Refunds | `e2e/paid.spec.ts` | TC9 | Positive | The Host cancels a match a player paid for: `/refunds` shows the player, 30.000 and the match; "Báo đã hoàn" → "Chờ người chơi xác nhận"; the player sees the reference and confirms → "Đã nhận lại tiền" | 1280 |
| Refunds | `e2e/paid.spec.ts` | TC10 | Negative | The player reports a refund did not arrive ("Báo chưa nhận được"): the player reads "Bạn đã báo chưa nhận được: <lý do>", the Host "<tên> báo chưa nhận được: <lý do>" | 1280 |
| Authoring | `e2e/paid.spec.ts` | TC11 | Positive | A paid draft made through the form shows fee, deposit and the recipient in "Người chơi sẽ thấy" | 1280 |
| Authoring | `e2e/paid.spec.ts` | TC12 | Negative | A deposit above the fee and a fee without payment details are refused; nothing is saved | 1280 |
| F8 routes | `e2e/paid.spec.ts` | TC13 | Boundary | No horizontal scroll: the payment page, `/refunds`, `/payments` with the "Đã nhận tiền" panel open | 360 |
| F8 routes | `e2e/paid.spec.ts` | TC14 | Positive | No serious or critical axe violations: the payment page, `/refunds`, `/payments` with "Không thấy tiền" open | 360 |
| Room | `e2e/trust.spec.ts` | TC1 | Positive | Two players in a match write to each other and each sees the other's message within 10 seconds without reloading (5-second poll); own messages read "Bạn" | 1280 |
| Room | `e2e/trust.spec.ts` | TC2 | Negative | A player outside the match opens the room: "Phòng chat chỉ dành cho Host và người đã tham gia kèo.", no composer | 1280 |
| Room | `e2e/trust.spec.ts` | TC3 | Boundary | A 2001-character message is refused in the browser (aria-invalid, "Tin nhắn dài tối đa 2.000 ký tự.") and nothing joins the list | 1280 |
| Room | `e2e/trust.spec.ts` | TC4 | Boundary | A room with 60 messages opens on the newest 50; "Xem tin cũ hơn" brings back "Tin số 1" (cursor page) | 1280 |
| Room | `e2e/trust.spec.ts` | TC5 | Positive | Reporting a message ("Spam hoặc quảng cáo" + description): the panel gives way to "Đã gửi báo cáo" | 1280 |
| Attendance | `e2e/trust.spec.ts` | TC6 | Positive | The Host marks a player "Có mặt" in "Quản lý kèo": the row reads "Có mặt", the participation is CHECKED_IN, and the player's public profile counts 1 under "Đã chơi" (outbox) | 1280 |
| Attendance | `e2e/trust.spec.ts` | TC7 | Negative | Two days before the match the row reads "Điểm danh mở lúc …" and there is no "Có mặt" button | 1280 |
| Reviews | `e2e/trust.spec.ts` | TC8 | Positive | Both players present, match completed (`cmd/e2e-fixture complete-match`): a player answers both questions, judges the other's level, tags "Thân thiện", sends; that player's block reads "Đã đánh giá" | 1280 |
| Reviews | `e2e/trust.spec.ts` | TC9 | Negative | A player marked absent opens the review page: "Chỉ người có mặt ở kèo mới đánh giá được.", no "Gửi đánh giá" | 1280 |
| Trust | `e2e/trust.spec.ts` | TC10 | Positive | Blocking a Host from their profile (panel, "Xác nhận chặn"): "Đã chặn …", the Host's match leaves "Gợi ý cho bạn"; self-heals with "Bỏ chặn" | 1280 |
| Trust | `e2e/trust.spec.ts` | TC11 | Positive | Reporting a player from their profile ("Khai sai trình độ" + description): "Đã gửi báo cáo" | 1280 |
| F9 routes | `e2e/trust.spec.ts` | TC12 | Boundary | No horizontal scroll: the room, the review page, a profile with the report panel open | 360 |
| F9 routes | `e2e/trust.spec.ts` | TC13 | Positive | No serious or critical axe violations: the room, a profile, "Quản lý kèo" with attendance, the review page | 360 |
| Admin access | `e2e/admin.spec.ts` | TC1 | Negative | A regular player opening `/admin/organizers` gets status 404 and "Không tìm thấy trang"; their header has no "Quản trị" link | 1280 |
| Admin access | `e2e/admin.spec.ts` | TC2 | Positive | The admin's header links "Quản trị"; the admin menu lists Đơn Host, Báo cáo vi phạm, Sân and Số liệu | 1280 |
| Organizers | `e2e/admin.spec.ts` | TC3 | Positive | The admin pages through "Chờ duyệt" to an application only this test made, approves it with a reason after "Xác nhận"; the applicant can then open "Tạo kèo" | 1280 |
| Organizers | `e2e/admin.spec.ts` | TC4 | Negative | Rejecting with no reason marks the reason invalid; the application stays pending | 1280 |
| Accounts | `e2e/admin.spec.ts` | TC5 | Positive | Suspending a player (reason + confirmation): the player's open session lands on `/login` with "Phiên đăng nhập đã kết thúc" at the next page; self-heals to ACTIVE | 1280 |
| Accounts | `e2e/admin.spec.ts` | TC6 | Negative | The admin's own account page offers no state change | 1280 |
| Moderation | `e2e/admin.spec.ts` | TC7 | Positive | Take a case, decide it with "Đóng báo cáo": status "Đã đóng", audit timeline "Lịch sử xử lý" has two lines, oldest first | 1280 |
| Moderation | `e2e/admin.spec.ts` | TC8 | Positive | A reported room message shows its text under "Nội dung bị báo cáo" | 1280 |
| Moderation | `e2e/admin.spec.ts` | TC9 | Negative | A decision with no text is refused; the case stays assigned | 1280 |
| My reports | `e2e/admin.spec.ts` | TC10 | Positive | The reporter reads the decision on `/reports` and appeals once with a reason: focused status "Đã gửi kháng nghị", the item reads "Đã có kháng nghị", the case is REOPENED | 1280 |
| My reports | `e2e/admin.spec.ts` | TC11 | Positive | The reported player sees the decided case without the reporter or the description | 1280 |
| My reports | `e2e/admin.spec.ts` | TC12 | Positive | The decision notification (outbox) opens `/reports` | 1280 |
| Venues | `e2e/admin.spec.ts` | TC13 | Positive | Save a draft, publish ("Đăng sân"): it shows on `/venues?area=`; self-heals by hiding it ("Xác nhận ẩn sân") | 1280 |
| Venues | `e2e/admin.spec.ts` | TC14 | Negative | Publishing a draft without coordinates is refused with an alert naming "tọa độ"; it stays a draft | 1280 |
| Metrics | `e2e/admin.spec.ts` | TC15 | Positive | Attendance and the discovery funnel render as numbers in tables | 1280 |
| F10 routes | `e2e/admin.spec.ts` | TC16 | Boundary | No horizontal scroll at 768px: the queues, an account, a case, the venue form, the metrics; at 360px: `/reports` | 768, 360 |
| F10 routes | `e2e/admin.spec.ts` | TC17 | Positive | No serious or critical axe violations on those pages | 768, 360 |

Shared helpers: `e2e/support/layout.ts` (`VIEWPORTS`, `expectNoHorizontalOverflow`), `e2e/support/a11y.ts` (`blockingA11yViolations`). Every later slice reuses them. `e2e/support/test.ts` (per-test `X-Forwarded-For`, changed from per-worker in F4; import `test` from here), `e2e/support/mailpit.ts` (`latestLink`) and `e2e/support/accounts.ts` (`createVerifiedAccount`, `uniqueEmail`) come from F3; F4 adds `createPlayer` (verified account with a finished profile) and `apiBlock`; specs that need the API are run in CI against a real API (see `src/web/README.md`).

F5 adds `e2e/support/global-setup.ts` (one admin per run, made with `cmd/bootstrap-admin`; workers log in as it from `seed.ts` and again every 10 minutes, since access tokens last 15) and `e2e/support/seed.ts` (`createHost`, `createVenue`, `createMatch`, `cancelMatch`, `createPlayerIn`, `uniqueArea`, `vietnamTime`). Discovery specs seed through the API and give each test an area of its own, so leftover data never changes what a test sees.

F6 adds `joinMode` and `depositMinor` to `createMatch` and `occupiedPlaces` to `seed.ts`, and `e2e/pages/ActivityPages.ts` (`ActivityPage`, `NotificationsPage`, `AppHeader`). Assertions right after a join or cancel wait up to 15 seconds: locally, ten workers hashing passwords at once kept the Next server busy long enough to pass the default 5.

F9 adds `sendMessageAs`, `recordAttendanceAs` and `completeMatch` to `seed.ts`, and `e2e/pages/TrustPages.ts` (`RoomPage`, `ReviewPage`, `ReportPanel`). `completeMatch` runs `go run ./cmd/e2e-fixture complete-match <id>` with `E2E_FIXTURES=1` and the API's `DATABASE_URL`: it moves the match 25 hours past its end and runs the API's own completion pass (retrying while another pass holds the row). Record attendance before calling it, since moving the match closes the attendance window.

F10 adds `reportAs`, `assignCaseAsAdmin`, `decideCaseAsAdmin`, `caseStatus`, `setAccountStateAsAdmin`, `adminAccountId` and `adminCredentials` to `seed.ts`, a `contact` argument to `applyToOrganize`, and `e2e/pages/AdminPages.ts` (`AdminFrame`, the queue pages with status filter and "Xem tiếp" paging, `AdminAccountPage`, `AdminCasePage`, `AdminVenueFormPage`, `AdminMetricsPage`, `MyReportsPage`). The global setup now also grants the E2E admin `identity.account.manage`. Admin queues are shared by every run and list oldest first, so tests open what they made by id or page to a row only they could have made.
| Drawn facts | `e2e/spirit.spec.ts` | TC1 | Positive | A match for "Mới chơi+ – Khá" draws 4 of 6 ruler cells beside the unchanged words on its card and its page; the card's "Còn 7/8 chỗ" draws 8 seats, 1 taken | 1280 |
| Drawn facts | `e2e/spirit.spec.ts` | TC2 | Positive | A new player's own profile: flip board "0", "Kèo đầu tiên của bạn sẽ được đếm ở đây.", dashed level lines, "Người mới"; the public profile reads exactly "0 kèo" without the invitation | 1280 |
| Tách | `e2e/spirit.spec.ts` | TC3 | Positive | An empty "Hoạt động" shows Tách waving (`aria-hidden`) beside "Tìm kèo" | 1280 |
| Tách | `e2e/spirit.spec.ts` | TC4 | Positive | Joining: Tách cheers after "Bạn đã tham gia"; opening the match again shows the outcome without Tách | 1280 |
| Tách | `e2e/spirit.spec.ts` | TC5 | Positive | A request waiting on the Host: "Đang chờ Host duyệt" with Tách waiting | 1280 |
| Tách | `e2e/spirit.spec.ts` | TC6 | Negative | A full match ("Kèo đã đủ người") has no Tách | 1280 |
| Avatars | `e2e/spirit.spec.ts` | TC7 | Positive | Choosing "Giày" shows the shoe on the own profile and to a guest on the public profile; self-heals with "Chữ cái đầu" | 1280 |
| Badges | `e2e/spirit.spec.ts` | TC8 | Positive | A new player's profile lists four badges, each "Chưa có" with 0/1, 0/10, 0/10, 0/5 | 1280 |
| Badges | `e2e/spirit.spec.ts` | TC9 | Positive | Marked present, match completed (`cmd/e2e-fixture complete-match`): "Kèo đầu tiên" reads "Đạt ngày dd/mm/yyyy", "Có mặt 10 kèo" 1/10 | 1280 |
| Badges | `e2e/spirit.spec.ts` | TC10 | Positive | A guest sees no badges until the player turns "Hiện huy hiệu trên hồ sơ công khai" on, then only the earned one, no "Chưa có"; self-heals by turning it off | 1280 |
| F10b routes | `e2e/spirit.spec.ts` | TC11 | Boundary | No horizontal scroll: a joined match with Tách, the own profile with badges, the profile editor | 360 |
| F10b routes | `e2e/spirit.spec.ts` | TC12 | Positive | No serious or critical axe violations: own profile, editor, public profile, empty "Hoạt động" | 1280 |
| Journey | `e2e/journey.spec.ts` | TC1 | Positive | Two people end to end: the player filters to the Host's area and opens the paid match (`/api/bff/analytics` answers 204 for both views), joins and reports the deposit; the Host confirms it and marks both players "Có mặt"; after `complete-match` the player reviews; the Host drafts and publishes a similar match through the form and it leads the player's "Gợi ý cho bạn" with "Cùng khu vực" | 1280 |
| Install | `e2e/journey.spec.ts` | TC2 | Positive | The manifest says "Badminton Hub", opens `/matches` standalone in the court colour; its 192, 512 and maskable 512 icons load as PNG; a tab icon is linked; no service worker is registered | 1280 |
| Video analysis | `e2e/analysis.spec.ts` | TC1 | Negative | A guest opening `/profile/analysis` is sent to `/login?next=…` and lands on the list after logging in | 1280 |
| Video analysis | `e2e/analysis.spec.ts` | TC2 | Positive | The profile links to "Phân tích video"; the empty list shows Tách waving (`aria-hidden`) beside the one link, which opens step 1 of the new-analysis page | 1280 |
| Video analysis | `e2e/analysis.spec.ts` | TC3 | Positive | A seeded one-minute doubles result is listed as "Đánh đôi · đã đọc 1:00" and opens with four court tiles and four people; the pacing player reads "120 m", the standing one "0 m"; the person listed on the left beyond the net reads "100% · 0%" left and right | 1280 |
| Video analysis | `e2e/analysis.spec.ts` | TC4 | Positive | Choosing "Người 2" replaces Người 1's numbers and "Ở cuối sân nhiều" with "0 m", "100% · 0% · 0%" and "Chơi sát lưới nhiều", sets `aria-pressed` and marks tile 2 on the court | 1280 |
| Video analysis | `e2e/analysis.spec.ts` | TC5 | Positive | A person seen in half the samples shows "Nhìn thấy trong video 50%" and the "kém tin cậy" remark | 1280 |
| Video analysis | `e2e/analysis.spec.ts` | TC6 | Boundary | A 29-second result says its remarks lack grounds; a 60-second one does not | 1280 |
| Video analysis | `e2e/analysis.spec.ts` | TC7 | Positive | "Phát" moves the clock off 0:00; "Dừng" holds it | 1280 |
| Video analysis | `e2e/analysis.spec.ts` | TC8 | Positive | Renaming a person shows in the list and the heading and survives a reload | 1280 |
| Video analysis | `e2e/analysis.spec.ts` | TC9 | Positive | "Giữ lại" keeps the result; "Xóa hẳn" returns to the empty list and the old address shows "Không tìm thấy phân tích này" | 1280 |
| Video analysis | `e2e/analysis.spec.ts` | TC10 | Negative | A result owned by another account in the same browser is neither listed nor opened | 1280 |
| Video analysis | `e2e/analysis.spec.ts` | TC11 | Negative | Continuing with no file, then with a PDF, is refused in words and stays on step 1 | 1280 |
| Video analysis | `e2e/analysis.spec.ts` | TC12 | Boundary | No horizontal scroll: the empty list, the new-analysis page, the list, a result with long names and its shot list naming a long-named receiver | 360 |
| Video analysis | `e2e/analysis.spec.ts` | TC13 | Positive | No serious or critical axe violations on those pages, nor on a result showing a person's shot list | 1280 |
| Video analysis | `e2e/analysis.spec.ts` | TC14 | Positive | A clip opens step 2 with four corner handles; Shift+arrow moves a handle; "Chọn video khác" returns to step 1 with no file chosen | 1280 |
| Video analysis | `e2e/analysis.spec.ts` | TC15 | Negative | The near-left corner dragged past the near-right one: "Bốn điểm đang chéo nhau…" and the clip is not read | 1280 |
| Video analysis | `e2e/analysis.spec.ts` | TC16 | Negative | The model answers 404: "Chưa tải được bộ nhận diện người chơi…" and the page is back on step 2 with its four handles | 1280 |
| Video analysis | `e2e/analysis.spec.ts` | TC17 | Positive | Shots: the first person reads "Cú đánh nhận ra được 0" and "Chưa nhận ra được cú đánh nào của Người 1."; "Người 3" reads 2 with two rows ("0:02 … tới Người 2 … 4,6 m", "0:20"); "Người 4"'s shot reaches the pacing player where they stood on arrival ("11,9 m") | 1280 |
| Video analysis | `e2e/analysis.spec.ts` | TC18 | Positive | At 0:00 the court draws no flight and no shuttle; choosing a shot holds the clock on it ("0:20 trên 1:00", "Phát") and draws one flight and the shuttle; a shot one second after another draws both flights and one shuttle | 1280 |
| Video analysis | `e2e/analysis.spec.ts` | TC19 | Boundary | A result stored without shots says shots were not read ("Thử phân tích lại video") and has no shot count; a result with an empty shot list says "Không nhận ra được cú đánh nào trong video này." and counts 0 | 1280 |

The video analysis (D-28) adds `e2e/support/analysis.ts` (`doublesAnalysis`, `seedAnalysis`: a result with known numbers written to the browser's IndexedDB) and `e2e/pages/AnalysisPages.ts` (`AnalysisListPage`, `NewAnalysisPage`, `AnalysisResultPage`). `e2e/fixtures/court.webm` is a four-second VP8 drawing of a court made for the marking-step tests. Seeded results carry four shots (D-29), so the shot list and the court's flight lines are covered. The spec never runs the person detector on real players nor reads shots from a real clip: that needs the 20 MB model and a real clip, and is checked by hand (`src/web/README.md`).
