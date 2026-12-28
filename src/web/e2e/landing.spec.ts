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
 *   Game aside    TC6  Positive — "Chơi nhanh" leads to /huyen-thoai-san-cau (D-30: a link out, never the game itself)
 *                 TC7  Negative — the clip is not downloaded before the visitor scrolls to it
 *                 TC8  Positive — the clip starts when scrolled to, and a visitor who stops it keeps it
 *                                 stopped after scrolling away and back (WCAG 2.2.2)
 *                 TC9  Negative — a visitor who asked for reduced motion gets a still picture until they
 *                                 press play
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

test.describe("Landing — game aside", () => {
  let landing: LandingPage;
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: test.info().title.startsWith("TC9") ? "reduce" : "no-preference" });
    landing = new LandingPage(page);
    await landing.goto();
  });

  test("TC6 — Positive: Chơi nhanh links to /huyen-thoai-san-cau", async () => {
    await expect(landing.quickPlayLink()).toHaveAttribute("href", "/huyen-thoai-san-cau");
  });

  test("TC7 — Negative: the clip is not downloaded before it is on screen", async ({ page }) => {
    const clips: string[] = [];
    page.on("request", (request) => {
      if (new URL(request.url()).pathname.endsWith(".mp4")) clips.push(request.url());
    });
    await page.reload();
    await page.waitForLoadState("networkidle");

    expect(clips).toEqual([]);
  });

  test("TC8 — Positive: the clip starts in view and stays stopped once the visitor stops it", async () => {
    test.skip(!(await landing.clipCanPlay()), "this browser build cannot decode H.264, so the clip cannot play here");

    await landing.clip().scrollIntoViewIfNeeded();
    await expect.poll(() => landing.clipIsPaused()).toBe(false);

    await landing.stopClipButton().click();
    expect(await landing.clipIsPaused()).toBe(true);

    await landing.scrollToTop();
    await landing.clip().scrollIntoViewIfNeeded();
    await expect(landing.startClipButton()).toBeVisible();
    expect(await landing.clipIsPaused()).toBe(true);

    await landing.startClipButton().click();
    await expect.poll(() => landing.clipIsPaused()).toBe(false);
  });

  test("TC9 — Negative: reduced motion leaves the clip still until play is pressed", async ({ page }) => {
    await landing.clip().scrollIntoViewIfNeeded();
    // Long enough for the clip to have started if it were going to: TC8 sees it start well inside this.
    await page.waitForTimeout(1500);
    expect(await landing.clipIsPaused()).toBe(true);

    test.skip(!(await landing.clipCanPlay()), "this browser build cannot decode H.264, so the clip cannot play here");
    await landing.startClipButton().click();
    await expect.poll(() => landing.clipIsPaused()).toBe(false);
  });
});
