/**
 * HUYỀN THOẠI SÂN CẦU `/huyen-thoai-san-cau` — the browser game, served as static files next to the app (D-30, ADR-024).
 *
 *   Reach       TC1  Positive — a signed-out visitor gets the game's title screen, not the login page
 *               TC2  Positive — two presses from the title screen put a court on screen
 *               TC5  Positive — the old address /san-nha, with or without a slash, leads here for good and
 *                               keeps the query string (D-32)
 *
 *   Isolation   TC3  Negative — the game asks only for its own files: nothing fails, nothing goes to
 *                               the API or to another host
 *               TC4  Negative — the landing page loads nothing of the game
 *
 * Read-only: the game keeps nothing on the server, so there is no state to undo.
 */
import { expect, test } from "@playwright/test";
import { GamePage } from "./pages/GamePage";

// Headless Chromium has no GPU; without this flag WebGL is refused and the game shows its "not supported" screen.
// The scene is then drawn on the processor. These checks are about reach and isolation, not about the picture, so
// the window is kept small: a quarter of the pixels to draw, and less taken from the specs running beside this one.
test.use({ launchOptions: { args: ["--enable-unsafe-swiftshader"] }, viewport: { width: 640, height: 360 } });

test.describe("HUYỀN THOẠI SÂN CẦU game", () => {
  // Two presses of a game drawn in software took more than the default 30 seconds on the CI runner.
  test.beforeEach(() => test.setTimeout(120_000));

  test("TC1 — Positive: a signed-out visitor reaches the title screen", async ({ page }) => {
    const game = new GamePage(page);
    const response = await game.goto();

    expect(response?.status()).toBe(200);
    expect(new URL(page.url()).pathname).toBe(GamePage.path);
    await expect(page).toHaveTitle("HUYỀN THOẠI SÂN CẦU");
    await expect(game.quickPlayButton()).toBeVisible();
  });

  test("TC2 — Positive: two presses lead to a court", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(String(error)));
    const game = new GamePage(page);
    await game.goto();

    await game.quickPlayButton().click();
    await game.startButton().click();

    await expect(game.court()).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("TC3 — Negative: the game asks only for its own files", async ({ page }) => {
    const origin = new URL(test.info().project.use.baseURL ?? "http://localhost").origin;
    const asked: string[] = [];
    const failed: string[] = [];
    page.on("request", (request) => asked.push(request.url()));
    page.on("requestfailed", (request) => failed.push(request.url()));
    page.on("response", (response) => {
      if (response.status() >= 400) failed.push(`${response.status()} ${response.url()}`);
    });
    const game = new GamePage(page);
    await game.goto();
    await game.quickPlayButton().click();
    await game.startButton().click();
    await expect(game.court()).toBeVisible();

    const foreign = asked.filter((url) => !url.startsWith("data:") && !url.startsWith("blob:") && !url.startsWith(`${origin}${GamePage.path}`));
    expect(foreign).toEqual([]);
    expect(failed).toEqual([]);
  });

  for (const old of ["/san-nha", "/san-nha/"]) {
    test(`TC5 — Positive: the old address ${old} leads to the game`, async ({ page, request }) => {
      const first = await request.get(`${old}?seed=7`, { maxRedirects: 0 });
      expect(first.status()).toBe(308);

      const response = await page.goto(`${old}?seed=7`);
      expect(response?.status()).toBe(200);
      const url = new URL(page.url());
      expect(url.pathname + url.search).toBe(`${GamePage.path}?seed=7`);
      await expect(new GamePage(page).quickPlayButton()).toBeVisible();
    });
  }

  test("TC4 — Negative: the landing page loads nothing of the game", async ({ page }) => {
    const asked: string[] = [];
    page.on("request", (request) => asked.push(new URL(request.url()).pathname));

    await page.goto("/");
    await page.waitForLoadState("networkidle");

    expect(asked.filter((path) => path.startsWith(GamePage.path))).toEqual([]);
  });
});
