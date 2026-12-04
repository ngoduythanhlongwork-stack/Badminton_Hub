# QA automation coverage

One row per automated scenario. Web specs live in `src/web/e2e/` (Playwright, JSDoc BDD header, no `.feature` files). Run with `npm run e2e` in `src/web`.

| Area | Spec | TC | Tag | Scenario | Viewports |
| --- | --- | --- | --- | --- | --- |
| Landing `/` | `e2e/landing.spec.ts` | TC1 | Positive | Exactly one h1 | 360, 768, 1280 |
| Landing `/` | `e2e/landing.spec.ts` | TC2 | Positive | "Tìm kèo" links to `/matches` | 360, 768, 1280 |
| Landing `/` | `e2e/landing.spec.ts` | TC3 | Positive | "Đăng ký" links to `/register` | 360, 768, 1280 |
| Landing `/` | `e2e/landing.spec.ts` | TC4 | Boundary | No horizontal scroll | 360, 768, 1280 |
| Landing `/` | `e2e/landing.spec.ts` | TC5 | Positive | No serious or critical axe violations (WCAG 2.2 AA) | 360, 768, 1280 |
| Auth | `e2e/auth.spec.ts` | TC1 | Positive | Register → link from Mailpit → verified → login → `/matches` with the account in the frame | 1280 |
| Auth | `e2e/auth.spec.ts` | TC2 | Negative | Wrong password: Vietnamese error, stays on `/login` | 1280 |
| Auth | `e2e/auth.spec.ts` | TC3 | Negative | `/login?next=https://evil.example` lands on `/matches` | 1280 |
| Auth | `e2e/auth.spec.ts` | TC4 | Positive | Reset link sets a new password; the old one fails | 1280 |
| Auth | `e2e/auth.spec.ts` | TC5 | Positive | After logout `/activity` redirects to `/login?next=%2Factivity` | 1280 |
| Auth | `e2e/auth.spec.ts` | TC6 | Negative | Login before verifying offers "Gửi lại email xác minh", which sends a new link | 1280 |
| Auth | `e2e/auth.spec.ts` | TC7 | Boundary | 11-character password refused on the client, no request sent | 1280 |
| Auth | `e2e/auth.spec.ts` | TC8 | Negative | Unknown verification token offers the resend form | 1280 |
| Auth routes | `e2e/auth.spec.ts` | TC9 | Boundary | No horizontal scroll on each auth route and `/matches` | 360 |
| Auth routes | `e2e/auth.spec.ts` | TC10 | Positive | No serious or critical axe violations on each auth route and `/matches` | 360 |

Shared helpers: `e2e/support/layout.ts` (`VIEWPORTS`, `expectNoHorizontalOverflow`), `e2e/support/a11y.ts` (`blockingA11yViolations`). Every later slice reuses them. `e2e/support/test.ts` (per-worker `X-Forwarded-For`; import `test` from here), `e2e/support/mailpit.ts` (`latestLink`) and `e2e/support/accounts.ts` (`createVerifiedAccount`, `uniqueEmail`) come from F3; specs that need the API are run in CI against a real API (see `src/web/README.md`).
