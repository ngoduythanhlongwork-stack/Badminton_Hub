# QA automation coverage

One row per automated scenario. Web specs live in `src/web/e2e/` (Playwright, JSDoc BDD header, no `.feature` files). Run with `npm run e2e` in `src/web`.

| Area | Spec | TC | Tag | Scenario | Viewports |
| --- | --- | --- | --- | --- | --- |
| Landing `/` | `e2e/landing.spec.ts` | TC1 | Positive | Exactly one h1 | 360, 768, 1280 |
| Landing `/` | `e2e/landing.spec.ts` | TC2 | Positive | "Tìm kèo" links to `/matches` | 360, 768, 1280 |
| Landing `/` | `e2e/landing.spec.ts` | TC3 | Positive | "Đăng ký" links to `/register` | 360, 768, 1280 |
| Landing `/` | `e2e/landing.spec.ts` | TC4 | Boundary | No horizontal scroll | 360, 768, 1280 |
| Landing `/` | `e2e/landing.spec.ts` | TC5 | Positive | No serious or critical axe violations (WCAG 2.2 AA) | 360, 768, 1280 |

Shared helpers: `e2e/support/layout.ts` (`VIEWPORTS`, `expectNoHorizontalOverflow`), `e2e/support/a11y.ts` (`blockingA11yViolations`). Every later slice reuses them.
