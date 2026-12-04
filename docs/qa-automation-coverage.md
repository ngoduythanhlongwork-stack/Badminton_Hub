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

Shared helpers: `e2e/support/layout.ts` (`VIEWPORTS`, `expectNoHorizontalOverflow`), `e2e/support/a11y.ts` (`blockingA11yViolations`). Every later slice reuses them. `e2e/support/test.ts` (per-test `X-Forwarded-For`, changed from per-worker in F4; import `test` from here), `e2e/support/mailpit.ts` (`latestLink`) and `e2e/support/accounts.ts` (`createVerifiedAccount`, `uniqueEmail`) come from F3; F4 adds `createPlayer` (verified account with a finished profile) and `apiBlock`; specs that need the API are run in CI against a real API (see `src/web/README.md`).
