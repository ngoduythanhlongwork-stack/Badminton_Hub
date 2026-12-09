/**
 * The whole journey, two people at once (plan F11): discover -> evaluate -> join -> pay -> play -> rate ->
 * better recommendations, plus what an installed app needs.
 *
 *   Journey   TC1  Positive — A player finds a Host's paid match in their area, opens it and joins (the list and
 *                             the match count as funnel views); reports the deposit; the Host confirms it and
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
  acknowledgeAs,
  completeMatch,
  createHost,
  createMatch,
  createPlayerIn,
  createVenue,
  joinAs,
  participationOf,
  reportTransferAs,
  uniqueArea,
  vietnamTime,
} from "./support/seed";
import { expect, test } from "./support/test";
import { LoginPage } from "./pages/AuthPages";
import { DEFAULT_DETAILS, ManageMatchPage, MatchFormPage } from "./pages/HostPages";
import { MatchDetailPage, MatchesPage } from "./pages/MatchPages";
import { PaymentPage } from "./pages/PaymentPages";
import { ReviewPage } from "./pages/TrustPages";

/** A Server Action, the API and sometimes its outbox in one round trip: slow under ten workers (F6). */
const AFTER_ACTION = { timeout: 15_000 };
/** Amounts and holds are written by the API's outbox a moment after the request (F8). */
const AMOUNTS_WRITTEN = { timeout: 30_000 };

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

  test("TC1 — Positive: discover, join, pay, play, rate, and the Host's next match is recommended", async ({ page, browser }, testInfo) => {
    const area = uniqueArea();
    const host = await createHost(page, "Lê Minh Khang");
    const venue = await createVenue(page, area);
    const title = "Kèo có phí tối nay";
    const match = await createMatch(page, host, venue, {
      title,
      feeMinor: 80000,
      depositMinor: 30000,
      startAt: new Date(Date.now() + 20 * 60_000),
      minutes: 60,
    });
    // A second player who is in and paid, so the review has someone to judge besides the Host.
    const other = await createPlayer(page, "Đặng Quốc Bảo");
    await joinAs(page, other, match.id);
    const otherReport = await reportTransferAs(page, other, (await participationOf(page, other, match.id)).id, "FT-OTHER-1");
    await acknowledgeAs(page, host, otherReport.id, 30000);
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
    await expect(detail.joinPanel()).toContainText("Đặt cọc 30.000");

    // Join: the place is held until the deposit is confirmed.
    await detail.join();
    await expect(detail.joinPanel()).toContainText("Đang giữ chỗ đến", AFTER_ACTION);
    await detail.joinPanel().getByRole("link", { name: "Chuyển khoản" }).click();
    const payment = new PaymentPage(page);
    await expect(payment.obligation("Tiền cọc")).toContainText("Chưa chuyển", AMOUNTS_WRITTEN);
    await payment.reportTransfer("Tiền cọc", "FT-JOURNEY-1");
    await expect(payment.report("Tiền cọc", "FT-JOURNEY-1")).toContainText("Chờ Host xác nhận", AFTER_ACTION);

    // The Host confirms the money and, once the match is on, marks both players present.
    const hostSide = await signedIn(browser, testInfo, host);
    try {
      const manage = new ManageMatchPage(hostSide.page);
      await manage.goto(match.id);
      await manage.confirmation("Phạm Thu Hà").receivedAll();
      await expect(manage.payment("Phạm Thu Hà")).toContainText("Đã nhận 30.000", AFTER_ACTION);
      // The confirmed deposit makes the place JOINED through the API's outbox, a moment after the page
      // re-rendered; attendance is offered to joined players only, so read the page again once both are in.
      for (const someone of [player, other]) {
        await expect.poll(async () => (await participationOf(page, someone, match.id)).status, AMOUNTS_WRITTEN).toBe("JOINED");
      }
      await manage.goto(match.id);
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
