/**
 * The whole journey, two people at once (plan F11): discover -> evaluate -> join -> play -> rate ->
 * better recommendations, plus what an installed app needs.
 *
 *   Journey   TC1  Positive — A player finds a Host's match in their area, opens it and asks to join (the list and
 *                             the match count as funnel views); sees how to reach the Host; the Host approves and
 *                             marks attendance; after the match the player reviews; the Host then drafts and
 *                             publishes a similar match through the form, and it leads the player's "Gợi ý cho bạn"
 *                             with "Cùng khu vực"
 *
 *   Install   TC2  Positive — The manifest names the app, opens on Tìm kèo in standalone, uses the court colour,
 *                             and its 192, 512 and maskable icons load; no service worker is registered, so nothing a
 *                             signed-in player saw is kept on the device
 *
 * The first match starts in 20 minutes so attendance is open (it opens 30 minutes before the start): it is
 * published through the API because the form refuses a match that runs past midnight, which a 20-minute lead
 * would hit late at night. Completing it uses `cmd/e2e-fixture complete-match` (DATABASE_URL), as trust.spec does.
 * Everything lives in an area of its own; nothing is shared with other specs.
 */
import type { Browser, Page, TestInfo } from "@playwright/test";
import { createPlayer } from "./support/accounts";
import {
  completeMatch,
  createHost,
  createMatch,
  createPlayerIn,
  createVenue,
  decideAs,
  joinAs,
  participationOf,
  uniqueArea,
  vietnamTime,
} from "./support/seed";
import { expect, test } from "./support/test";
import { LoginPage } from "./pages/AuthPages";
import { DEFAULT_DETAILS, ManageMatchPage, MatchFormPage } from "./pages/HostPages";
import { MatchDetailPage, MatchesPage } from "./pages/MatchPages";
import { ReviewPage } from "./pages/TrustPages";

/** A Server Action, the API and sometimes its outbox in one round trip: slow under ten workers (F6). */
const AFTER_ACTION = { timeout: 15_000 };

async function login(page: Page, email: string, password: string) {
  const login = new LoginPage(page);
  await login.goto();
  await login.login(email, password);
  await page.waitForURL(/\/matches/);
}

/** A second person in the same test, in a browser context of their own. */
async function signedIn(browser: Browser, testInfo: TestInfo, account: { email: string; password: string }) {
  const context = await browser.newContext({ baseURL: testInfo.project.use.baseURL });
  const page = await context.newPage();
  await login(page, account.email, account.password);
  return { page, close: () => context.close() };
}

/** The BFF's answer to the view the page reports: 204 only once the API has recorded the event. */
function funnelView(page: Page, eventType: "SearchSubmitted" | "MatchDetailViewed") {
  return page.waitForResponse((response) => {
    const request = response.request();
    if (request.method() !== "POST" || !response.url().endsWith("/api/bff/analytics")) return false;
    try {
      return request.postDataJSON()?.eventType === eventType;
    } catch {
      return false;
    }
  }, AFTER_ACTION);
}

/** "2026-12-11": the date in Vietnam `days` from today, as a date input takes it. */
function vietnamDate(days: number): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(vietnamTime(days, 12));
}

test.describe("Journey", () => {
  // Nine screens and two people: well past the default 30 seconds when ten workers share the API.
  test.describe.configure({ timeout: 180_000 });

  test("TC1 — Positive: discover, ask to join, play, rate, and the Host's next match is recommended", async ({
    page,
    browser,
  }, testInfo) => {
    const area = uniqueArea();
    const host = await createHost(page, "Lê Minh Khang");
    const venue = await createVenue(page, area);
    const title = "Kèo có phí tối nay";
    const match = await createMatch(page, host, venue, {
      title,
      feeMinor: 80000,
      joinMode: "APPROVAL_REQUIRED",
      hostContact: "0900 111 222 (Zalo Khang)",
      startAt: new Date(Date.now() + 20 * 60_000),
      minutes: 60,
    });
    // A second player who is in, so the review has someone to judge besides the Host.
    const other = await createPlayer(page, "Đặng Quốc Bảo");
    await joinAs(page, other, match.id);
    await decideAs(page, host, match.id, (await participationOf(page, other, match.id)).id, "approve");
    const player = await createPlayerIn(page, area, "Phạm Thu Hà");

    // Discover: the player looks for matches in their area. The list is a funnel view.
    await login(page, player.email, player.password);
    const matches = new MatchesPage(page);
    const listed = funnelView(page, "SearchSubmitted");
    await matches.filterByArea(area);
    expect((await listed).status()).toBe(204);
    await expect(matches.listedMatch(title)).toBeVisible();

    // Evaluate: the match page is a funnel view too.
    const viewed = funnelView(page, "MatchDetailViewed");
    await matches.openMatch(title);
    await page.waitForURL((url) => url.pathname === `/matches/${match.id}`);
    expect((await viewed).status()).toBe(204);
    const detail = new MatchDetailPage(page);
    await expect(detail.joinPanel()).toContainText("Trả trực tiếp cho Host");
    await expect(detail.contact()).toHaveCount(0);

    // Ask to join: the player can reach the Host at once, and has a place only once the Host approves.
    await detail.join();
    await expect(detail.joinPanel()).toContainText("Đang chờ Host duyệt", AFTER_ACTION);
    await expect(detail.contact()).toContainText("0900 111 222 (Zalo Khang)");

    // The Host approves the request and, since the match is about to start, marks both players present.
    const hostSide = await signedIn(browser, testInfo, host);
    try {
      const manage = new ManageMatchPage(hostSide.page);
      await manage.goto(match.id);
      await manage.approve("Phạm Thu Hà");
      await expect(manage.group("Đã tham gia")).toContainText("Phạm Thu Hà", AFTER_ACTION);
      for (const name of ["Phạm Thu Hà", "Đặng Quốc Bảo"]) {
        await manage.attendance(name, "Có mặt");
        await expect(manage.attendanceState(name)).toHaveText(/Có mặt/, AFTER_ACTION);
      }
    } finally {
      await hostSide.close();
    }
    completeMatch(match.id);

    // Rate: the player reviews the match, the Host and the other player.
    const review = new ReviewPage(page);
    await review.goto(match.id);
    await review.rate("Kèo hôm đó thế nào?", "Tốt");
    await review.rate("Host tổ chức thế nào?", "Rất tốt");
    await review.judgeSkill("Đặng Quốc Bảo", "Đúng như hồ sơ");
    await review.submit();
    await expect(review.player("Đặng Quốc Bảo")).toContainText("Đã đánh giá", AFTER_ACTION);

    // The Host puts on a similar match through the form; it leads the player's recommendations.
    const next = "Kèo đôi tối thứ Năm cùng sân";
    const hostAgain = await signedIn(browser, testInfo, host);
    try {
      const form = new MatchFormPage(hostAgain.page);
      await form.gotoNew();
      await form.chooseVenue(area, venue.name);
      await form.fill({ ...DEFAULT_DETAILS, title: next, date: vietnamDate(2) });
      await form.saveDraft();
      await hostAgain.page.waitForURL(/\/matches\/[0-9a-f-]{36}\/manage(\?|$)/, AFTER_ACTION);
      const manage = new ManageMatchPage(hostAgain.page);
      await manage.publish();
      await expect(manage.state()).toContainText("Đang nhận người", AFTER_ACTION);
    } finally {
      await hostAgain.close();
    }
    await matches.goto();
    const recommended = matches.recommendations().getByRole("article").first();
    await expect(recommended).toContainText(next);
    await expect(recommended).toContainText("Cùng khu vực");
  });
});

test.describe("Install", () => {
  test("TC2 — Positive: the manifest and icons make the app installable, and no service worker caches anything", async ({ page }) => {
    await page.goto("/");
    const href = await page.locator('link[rel="manifest"]').getAttribute("href");
    expect(href).toBeTruthy();
    const response = await page.request.get(href!);
    expect(response.ok()).toBe(true);
    const manifest = await response.json();
    expect(manifest).toMatchObject({
      name: "Badminton Hub",
      short_name: "Badminton Hub",
      start_url: "/matches",
      display: "standalone",
      theme_color: "#175a45",
      lang: "vi",
    });
    const icons: { src: string; sizes: string; purpose?: string }[] = manifest.icons;
    expect(icons.map((icon) => `${icon.sizes} ${icon.purpose ?? "any"}`).sort()).toEqual([
      "192x192 any",
      "512x512 any",
      "512x512 maskable",
    ]);
    for (const icon of icons) {
      const image = await page.request.get(icon.src);
      expect(image.ok(), icon.src).toBe(true);
      expect(image.headers()["content-type"]).toBe("image/png");
    }
    await expect(page.locator('link[rel="icon"]').first()).toHaveAttribute("href", /icon/);
    expect(await page.evaluate(async () => (await navigator.serviceWorker?.getRegistrations())?.length ?? 0)).toBe(0);
  });
});
