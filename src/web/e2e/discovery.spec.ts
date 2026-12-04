/**
 * Match and venue discovery (plan F5)
 *
 *   List        TC1  Positive — A guest sees a published match and opens its detail: time, venue, level, fee, Host, court note
 *               TC2  Positive — The list is in start-time order, earliest first
 *               TC3  Positive — Filtering by area through "Bộ lọc" changes the URL and the results
 *               TC4  Boundary — Scrolling loads the next page; every match shows once
 *
 *   Detail      TC5  Positive — A cancelled match still opens and says it is cancelled; it leaves the list
 *               TC6  Positive — Times are the venue's even when the browser is in New York
 *               TC7  Negative — An unknown or malformed match id shows "Không tìm thấy kèo"
 *
 *   Recommend   TC8  Positive — A player with a finished profile sees "Gợi ý cho bạn" with plain-word reasons ("Cùng khu vực", never "gần")
 *               TC9  Positive — Recommendations step aside while filtering
 *
 *   Venues      TC10 Positive — A venue is listed under its area; its page leads to that area's matches
 *
 *   Layout      TC11 Boundary — A 120-character Vietnamese title causes no horizontal scroll at 360px (list and detail)
 *               TC12 Positive — No serious or critical axe violations on /matches, a match, /venues and a venue at 360px
 *
 *   New player  TC13 Positive — A signed-in player without a profile sees the prompt to finish it, not recommendations
 *
 * Needs the API (TRUSTED_PROXY_CIDRS=127.0.0.0/8), Mailpit, and the E2E admin from e2e/support/global-setup.ts.
 * Every test seeds its own venue in an area of its own and looks only there, so earlier runs and
 * parallel tests never change what it sees. Seeded matches start in the future and expire on their own.
 */
import { createVerifiedAccount } from "./support/accounts";
import { blockingA11yViolations } from "./support/a11y";
import { expectNoHorizontalOverflow, VIEWPORTS } from "./support/layout";
import { cancelMatch, createHost, createMatch, createPlayerIn, createVenue, uniqueArea, vietnamTime } from "./support/seed";
import { expect, test } from "./support/test";
import { LoginPage } from "./pages/AuthPages";
import { MatchDetailPage, MatchesPage, VenuesPage } from "./pages/MatchPages";
import type { Page } from "@playwright/test";

async function login(page: Page, email: string, password: string) {
  const login = new LoginPage(page);
  await login.goto();
  await login.login(email, password);
  await page.waitForURL(/\/(matches|onboarding)/);
}

function areaSearch(area: string) {
  return `?area=${encodeURIComponent(area)}`;
}

test.describe("Discovery list", () => {
  test("TC1 — Positive: a guest sees a published match and opens its detail", async ({ page }) => {
    const area = uniqueArea();
    const host = await createHost(page, "Lê Minh Khang");
    const venue = await createVenue(page, area);
    const match = await createMatch(page, host, venue, {
      title: "Đánh đôi giao lưu tối thứ Bảy",
      startAt: vietnamTime(2, 19),
      feeMinor: 80000,
    });

    const matches = new MatchesPage(page);
    await matches.goto(areaSearch(area));
    await expect(matches.listedMatch(match.title)).toContainText("19:00–21:00");
    await expect(matches.listedMatch(match.title)).toContainText("Còn 7/8 chỗ");
    await matches.openMatch(match.title);

    const detail = new MatchDetailPage(page);
    await expect(detail.title()).toHaveText(match.title);
    await expect(detail.fact("Sân")).toContainText(venue.name);
    await expect(detail.fact("Sân")).toContainText(`1 Lữ Gia, ${area}`);
    await expect(detail.fact("Trình độ")).toHaveText("Mới chơi+ – Khá");
    await expect(detail.fact("Phí")).toContainText("80.000");
    await expect(detail.host()).toContainText("Lê Minh Khang");
    await expect(detail.text("Host tự xác nhận đã có sân; Badminton Hub không bảo đảm việc đặt sân.")).toBeVisible();
  });

  test("TC2 — Positive: the list is in start-time order, earliest first", async ({ page }) => {
    const area = uniqueArea();
    const host = await createHost(page);
    const venue = await createVenue(page, area);
    // Created out of order on purpose.
    await createMatch(page, host, venue, {
      title: "Kèo thứ ba",
      startAt: vietnamTime(3, 18),
    });
    await createMatch(page, host, venue, {
      title: "Kèo thứ nhất",
      startAt: vietnamTime(1, 18),
    });
    await createMatch(page, host, venue, {
      title: "Kèo thứ hai",
      startAt: vietnamTime(2, 18),
    });

    const matches = new MatchesPage(page);
    await matches.goto(areaSearch(area));
    await expect.poll(() => matches.listedTitles()).toEqual(["Kèo thứ nhất", "Kèo thứ hai", "Kèo thứ ba"]);
  });

  test("TC3 — Positive: filtering by area changes the URL and the results", async ({ page }) => {
    const [areaA, areaB] = [uniqueArea(), uniqueArea()];
    const host = await createHost(page);
    await createMatch(page, host, await createVenue(page, areaA, "Sân Kỳ Hòa"), { title: "Kèo ở khu A" });
    // A Host cannot hold two matches at the same time (schedule_conflict), so B starts a day later.
    await createMatch(page, host, await createVenue(page, areaB, "Sân Tao Đàn"), { title: "Kèo ở khu B", startAt: vietnamTime(3, 19) });

    const matches = new MatchesPage(page);
    await matches.goto(areaSearch(areaA));
    await expect.poll(() => matches.listedTitles()).toEqual(["Kèo ở khu A"]);
    await matches.filterByArea(areaB);
    await expect(page).toHaveURL(new RegExp(`[?&]area=${encodeURIComponent(areaB).replace(/%20/g, "\\+")}(&|$)`));
    await expect.poll(() => matches.listedTitles()).toEqual(["Kèo ở khu B"]);
  });

  test("TC4 — Boundary: scrolling loads the next page and every match shows once", async ({ page }) => {
    const area = uniqueArea();
    const host = await createHost(page);
    const venue = await createVenue(page, area);
    // 14 > one page of 12.
    const titles: string[] = [];
    for (let i = 0; i < 14; i += 1) {
      const title = `Kèo số ${String(i + 1).padStart(2, "0")}`;
      titles.push(title);
      // Back to back, so one Host's matches never overlap (schedule_conflict).
      await createMatch(page, host, venue, {
        title,
        startAt: vietnamTime(1, 6, i * 60),
        minutes: 60,
      });
    }

    const matches = new MatchesPage(page);
    await matches.goto(areaSearch(area));
    await expect.poll(() => matches.listedTitles()).toHaveLength(12);
    await matches.scrollToEnd();
    await expect.poll(() => matches.listedTitles()).toEqual(titles);
    await expect(page.getByText("Đã hết kèo khớp bộ lọc này.")).toBeVisible();
  });
});

test.describe("Match detail", () => {
  test("TC5 — Positive: a cancelled match still opens, says it is cancelled, and leaves the list", async ({ page }) => {
    const area = uniqueArea();
    const host = await createHost(page);
    const venue = await createVenue(page, area);
    const match = await createMatch(page, host, venue, {
      title: "Kèo bị hủy vì sân bảo trì",
    });
    await cancelMatch(page, host, match.id);

    const detail = new MatchDetailPage(page);
    await detail.goto(match.id);
    await expect(detail.title()).toHaveText(match.title);
    await expect(detail.status("Đã hủy")).toBeVisible();
    await expect(detail.text("Kèo này đã bị hủy, không còn diễn ra.")).toBeVisible();

    const matches = new MatchesPage(page);
    await matches.goto(areaSearch(area));
    await expect(matches.emptyMessage()).toBeVisible();
  });

  test.describe("in another time zone", () => {
    test.use({ timezoneId: "America/New_York" });

    test("TC6 — Positive: times are the venue's even when the browser is in New York", async ({ page }) => {
      const area = uniqueArea();
      const host = await createHost(page);
      const venue = await createVenue(page, area);
      const match = await createMatch(page, host, venue, {
        title: "Kèo tối giờ Việt Nam",
        startAt: vietnamTime(2, 19, 30),
        minutes: 90,
      });

      const matches = new MatchesPage(page);
      await matches.goto(areaSearch(area));
      await expect(matches.listedMatch(match.title)).toContainText("19:30–21:00");
      const detail = new MatchDetailPage(page);
      await detail.goto(match.id);
      await expect(detail.fact("Thời gian")).toContainText("19:30–21:00");
    });
  });

  test("TC7 — Negative: an unknown or malformed match id shows 'Không tìm thấy kèo'", async ({ page }) => {
    const detail = new MatchDetailPage(page);
    for (const id of ["00000000-0000-4000-8000-000000000000", "khong-phai-id"]) {
      await detail.goto(id);
      await expect(detail.title()).toHaveText("Không tìm thấy kèo");
    }
  });
});

test.describe("Recommendations", () => {
  test("TC8 — Positive: a player with a finished profile sees recommendations with plain-word reasons", async ({ page }) => {
    const area = uniqueArea();
    const host = await createHost(page);
    const venue = await createVenue(page, area);
    const match = await createMatch(page, host, venue, {
      title: "Kèo hợp với Thu Hà",
      startAt: vietnamTime(2, 19),
    });
    const player = await createPlayerIn(page, area);
    await login(page, player.email, player.password);

    const matches = new MatchesPage(page);
    await matches.goto();
    const recommended = matches.recommendations();
    await expect(recommended).toContainText(match.title);
    await expect(recommended).toContainText("Cùng khu vực");
    await expect(recommended).toContainText("Cùng trình độ");
    await expect(recommended).not.toContainText(/gần/i);
  });

  test("TC9 — Positive: recommendations step aside while filtering", async ({ page }) => {
    const area = uniqueArea();
    const host = await createHost(page);
    await createMatch(page, host, await createVenue(page, area), {
      title: "Kèo để lọc",
    });
    const player = await createPlayerIn(page, area);
    await login(page, player.email, player.password);

    const matches = new MatchesPage(page);
    await matches.goto();
    await expect(matches.recommendations()).toBeVisible();
    await matches.goto(areaSearch(area));
    await expect.poll(() => matches.listedTitles()).toEqual(["Kèo để lọc"]);
    await expect(matches.recommendations()).toHaveCount(0);
  });
});

test.describe("Venues", () => {
  test("TC10 — Positive: a venue is listed under its area and leads to that area's matches", async ({ page }) => {
    const area = uniqueArea();
    const host = await createHost(page);
    const venue = await createVenue(page, area, "Sân Nguyễn Du");
    await createMatch(page, host, venue, { title: "Kèo ở sân Nguyễn Du" });

    const venues = new VenuesPage(page);
    await venues.goto(areaSearch(area));
    await venues.openVenue(venue.name);
    await expect(venues.heading()).toHaveText(venue.name);
    await expect(page.getByRole("main")).toContainText("120.000");
    await venues.showMatchesInArea(area);
    await expect(page).toHaveURL(/\/matches\?area=/);
    await expect.poll(() => new MatchesPage(page).listedTitles()).toEqual(["Kèo ở sân Nguyễn Du"]);
  });
});

test.describe("Discovery — mobile 360px", () => {
  test.use({ viewport: VIEWPORTS.mobile });

  test("TC11 — Boundary: a 120-character Vietnamese title causes no horizontal scroll", async ({ page }) => {
    const area = uniqueArea();
    const host = await createHost(page);
    const venue = await createVenue(page, area);
    const title =
      "Giao lưu cầu lông đánh đôi nam nữ trình độ trung bình khá tối thứ Bảy ở sân Phú Thọ, ưu tiên người mới chuyển đến Quận 1";
    expect(title).toHaveLength(120);
    const match = await createMatch(page, host, venue, { title });

    const matches = new MatchesPage(page);
    await matches.goto(areaSearch(area));
    await expect(matches.listedMatch(title)).toBeVisible();
    await expectNoHorizontalOverflow(page);
    const detail = new MatchDetailPage(page);
    await detail.goto(match.id);
    await expect(detail.title()).toHaveText(title);
    await expectNoHorizontalOverflow(page);
  });

  test("TC12 — Positive: no serious or critical axe violations on the discovery pages", async ({ page }) => {
    const area = uniqueArea();
    const host = await createHost(page);
    const venue = await createVenue(page, area);
    const match = await createMatch(page, host, venue, {
      title: "Kèo kiểm tra trợ năng",
    });
    const player = await createPlayerIn(page, area);
    await login(page, player.email, player.password);

    for (const path of ["/matches", `/matches${areaSearch(area)}`, `/matches/${match.id}`, "/venues", `/venues/${venue.id}`]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      expect(await blockingA11yViolations(page), path).toEqual([]);
    }
  });
});

test.describe("Discovery for a new account", () => {
  test("TC13 — Positive: a signed-in player without a profile sees the prompt, not recommendations", async ({ page }) => {
    const { email, password } = await createVerifiedAccount(page);
    await login(page, email, password);
    const matches = new MatchesPage(page);
    await matches.goto();
    await expect(page.getByRole("main").getByRole("link", { name: "Tạo hồ sơ" })).toBeVisible();
    await expect(matches.recommendations()).toHaveCount(0);
  });
});
