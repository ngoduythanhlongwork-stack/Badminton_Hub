/**
 * Landing `/` — the public entry point (plan F1, PRD sitemap §9).
 *
 *   Structure     TC1  Positive — exactly one h1 at 360, 768 and 1280 px
 *
 *   Entry links   TC2  Positive — "Tìm kèo" leads to /matches (the old buttons did nothing)
 *                 TC3  Positive — "Đăng ký" leads to /register
 *
 *   Layout        TC4  Boundary — no horizontal scroll at 360, 768 and 1280 px
 *
 *   A11y          TC5  Positive — no serious or critical axe violations (WCAG 2.2 AA)
 *
 * Read-only: the page has no state to undo.
 */
import { expect, test } from "@playwright/test";
import { LandingPage } from "./pages/LandingPage";
import { blockingA11yViolations } from "./support/a11y";
import { expectNoHorizontalOverflow, VIEWPORTS, type ViewportName } from "./support/layout";

for (const name of Object.keys(VIEWPORTS) as ViewportName[]) {
  test.describe(`Landing — ${name} ${VIEWPORTS[name].width}px`, () => {
    test.use({ viewport: VIEWPORTS[name] });

    let landing: LandingPage;
    test.beforeEach(async ({ page }) => {
      landing = new LandingPage(page);
      await landing.goto();
    });

    test("TC1 — Positive: exactly one h1", async () => {
      await expect(landing.headings()).toHaveCount(1);
    });

    test("TC2 — Positive: Tìm kèo links to /matches", async () => {
      await expect(landing.findMatchesLink()).toHaveAttribute("href", "/matches");
    });

    test("TC3 — Positive: Đăng ký links to /register", async () => {
      await expect(landing.registerLink()).toHaveAttribute("href", "/register");
    });

    test("TC4 — Boundary: no horizontal scroll", async ({ page }) => {
      await expectNoHorizontalOverflow(page);
    });

    test("TC5 — Positive: no serious or critical axe violations", async ({ page }) => {
      expect(await blockingA11yViolations(page)).toEqual([]);
    });
  });
}
