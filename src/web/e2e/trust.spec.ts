/**
 * Playing and trust: the match room, attendance, post-match reviews, reports and blocks (plan F9)
 *
 *   Room        TC1  Positive — Two players in the match write to each other and each sees the other's message
 *                              within 10 seconds, without reloading
 *               TC2  Negative — A player outside the match cannot open its room: the page says who it is for, no composer
 *               TC3  Boundary — A 2001-character message is refused before it is sent, with the reason
 *               TC4  Boundary — A room with 60 messages opens on the newest; "Xem tin cũ hơn" brings the first ones back
 *               TC5  Positive — Reporting a message: reason and description, then the page says the report was sent
 *
 *   Attendance  TC6  Positive — The Host marks a player present in "Quản lý kèo": the row reads "Có mặt" and the
 *                              player's public profile counts the match under "Đã chơi"
 *               TC7  Negative — Two days before the match the Host is told when attendance opens, and cannot mark anyone
 *
 *   Reviews     TC8  Positive — After the match is completed, a player who was there reviews another who was there;
 *                              the page then reads "Đã đánh giá" for that player
 *               TC9  Negative — A player marked absent cannot review: the page says only those present can
 *
 *   Trust       TC10 Positive — Blocking a Host from their profile takes the Host's match out of "Gợi ý cho bạn";
 *                              the profile says so and the block can be undone
 *               TC11 Positive — Reporting a player from their profile
 *
 *   Layout      TC12 Boundary — No horizontal scroll at 360px: the room, the review page, a profile with the report panel open
 *               TC13 Positive — No serious or critical axe violations on those pages and on "Quản lý kèo" with attendance
 *
 * Needs the API (TRUSTED_PROXY_CIDRS=127.0.0.0/8) with its outbox worker (profile counts are written shortly after
 * attendance), and DATABASE_URL for `cmd/e2e-fixture complete-match`: a match completes 24 hours after its end,
 * which no test can wait for. Every test makes its own Host, venue (in an area of its own), match and players;
 * matches are free so no payment step gets in the way.
 */
import type { Browser, Page, TestInfo } from "@playwright/test";
import { createPlayer } from "./support/accounts";
import { blockingA11yViolations } from "./support/a11y";
import { expectNoHorizontalOverflow, VIEWPORTS } from "./support/layout";
import {
  completeMatch,
  createHost,
  createMatch,
  createPlayerIn,
  createVenue,
  joinAs,
  participationOf,
  recordAttendanceAs,
  sendMessageAs,
  uniqueArea,
  vietnamTime,
} from "./support/seed";
import { expect, test } from "./support/test";
import { LoginPage } from "./pages/AuthPages";
import { MatchesPage } from "./pages/MatchPages";
import { ManageMatchPage } from "./pages/HostPages";
import { PlayerPage } from "./pages/PlayerPages";
import { ReviewPage, RoomPage } from "./pages/TrustPages";

/** A Server Action and the API in one round trip: slow under ten workers (F6). */
const AFTER_ACTION = { timeout: 15_000 };
/** The room reads again every 5 seconds while the tab is visible (plan F9). */
const WITHIN_POLL = { timeout: 10_000 };
/** Profile counts are written by the API's outbox after attendance. */
const OUTBOX = { timeout: 30_000 };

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

/** A free match with a Host and two players in it. `soon` starts it in 20 minutes, so attendance is already open. */
async function playedMatch(page: Page, { soon = false } = {}) {
  const host = await createHost(page, "Lê Minh Khang");
  const venue = await createVenue(page, uniqueArea());
  const startAt = soon ? new Date(Date.now() + 20 * 60_000) : vietnamTime(2, 19);
  const match = await createMatch(page, host, venue, { title: "Kèo giao lưu tối thứ Sáu", feeMinor: 0, startAt });
  const first = await createPlayer(page, "Vũ Minh Châu");
  const second = await createPlayer(page, "Đặng Quốc Bảo");
  await joinAs(page, first, match.id);
  await joinAs(page, second, match.id);
  return { host, venue, match, first, second };
}

test.describe("Room", () => {
  test("TC1 — Positive: two players in the match see each other's messages within 10 seconds", async ({ page, browser }, testInfo) => {
    const { match, first, second } = await playedMatch(page);
    await login(page, first.email, first.password);
    const mine = new RoomPage(page);
    await mine.goto(match.id);
    await expect(mine.heading()).toHaveText("Phòng chat");

    const other = await signedIn(browser, testInfo, second);
    try {
      const theirs = new RoomPage(other.page);
      await theirs.goto(match.id);
      await mine.send("Mình đến lúc 18:45 nhé, ai mang cầu?");
      await expect(mine.message("Mình đến lúc 18:45 nhé")).toContainText("Bạn", AFTER_ACTION);
      await expect(theirs.message("Mình đến lúc 18:45 nhé")).toContainText("Vũ Minh Châu", WITHIN_POLL);

      await theirs.send("Mình mang một ống cầu.");
      await expect(mine.message("Mình mang một ống cầu.")).toContainText("Đặng Quốc Bảo", WITHIN_POLL);
    } finally {
      await other.close();
    }
  });

  test("TC2 — Negative: a player outside the match cannot open its room", async ({ page }) => {
    const { match } = await playedMatch(page);
    const outsider = await createPlayer(page, "Trịnh Hoài Nam");
    await login(page, outsider.email, outsider.password);
    const room = new RoomPage(page);
    await room.goto(match.id);
    await expect(room.closed()).toBeVisible();
    await expect(room.composer()).toHaveCount(0);
  });

  test("TC3 — Boundary: a 2001-character message is refused before it is sent", async ({ page }) => {
    const { match, first } = await playedMatch(page);
    await login(page, first.email, first.password);
    const room = new RoomPage(page);
    await room.goto(match.id);
    await room.send("a".repeat(2001));
    await expect(room.composer()).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByRole("main").getByText("Tin nhắn dài tối đa 2.000 ký tự.")).toBeVisible();
    await expect(room.log().getByRole("listitem")).toHaveCount(0);
  });

  test("TC4 — Boundary: a room with 60 messages opens on the newest and loads older ones on request", async ({ page }) => {
    const { match, first, second } = await playedMatch(page);
    for (let index = 1; index <= 60; index += 1) {
      await sendMessageAs(page, index % 2 ? first : second, match.id, `Tin số ${index} về giờ đến sân`);
    }
    await login(page, first.email, first.password);
    const room = new RoomPage(page);
    await room.goto(match.id);
    await expect(room.message("Tin số 60 về")).toBeVisible();
    await expect(room.message("Tin số 1 về")).toHaveCount(0);
    await room.showOlder();
    await expect(room.message("Tin số 1 về")).toBeVisible(AFTER_ACTION);
    await expect(room.log().getByRole("listitem")).toHaveCount(60);
  });

  test("TC5 — Positive: reporting a message", async ({ page }) => {
    const { match, first, second } = await playedMatch(page);
    await sendMessageAs(page, second, match.id, "Nội dung quảng cáo vợt giá rẻ, inbox ngay");
    await login(page, first.email, first.password);
    const room = new RoomPage(page);
    await room.goto(match.id);
    const report = await room.openReport("Nội dung quảng cáo vợt");
    await report.send("Spam hoặc quảng cáo", "Gửi quảng cáo bán vợt vào phòng chat của kèo.");
    await expect(room.notice()).toContainText("Đã gửi báo cáo", AFTER_ACTION);
  });
});

test.describe("Attendance", () => {
  test("TC6 — Positive: the Host marks a player present and the player's profile counts the match", async ({ page }) => {
    const { host, match, first } = await playedMatch(page, { soon: true });
    await login(page, host.email, host.password);
    const manage = new ManageMatchPage(page);
    await manage.goto(match.id);
    await manage.attendance("Vũ Minh Châu", "Có mặt");
    await expect(manage.attendanceState("Vũ Minh Châu")).toHaveText(/Có mặt/, AFTER_ACTION);
    expect((await participationOf(page, first, match.id)).status).toBe("CHECKED_IN");

    const profile = new PlayerPage(page);
    await expect
      .poll(async () => {
        await profile.goto(first.accountId);
        return (await profile.fact("Đã chơi").textContent())?.trim();
      }, OUTBOX)
      .toMatch(/^1\b/);
  });

  test("TC7 — Negative: two days before the match attendance is not open yet", async ({ page }) => {
    const { host, match } = await playedMatch(page);
    await login(page, host.email, host.password);
    const manage = new ManageMatchPage(page);
    await manage.goto(match.id);
    await expect(manage.attendanceState("Vũ Minh Châu")).toContainText("Điểm danh mở lúc");
    await expect(manage.participant("Vũ Minh Châu").getByRole("button", { name: /^Có mặt/ })).toHaveCount(0);
  });
});

test.describe("Reviews", () => {
  test("TC8 — Positive: after the match, a player who was there reviews another who was there", async ({ page }) => {
    const { host, match, first, second } = await playedMatch(page, { soon: true });
    for (const player of [first, second]) {
      await recordAttendanceAs(page, host, match.id, (await participationOf(page, player, match.id)).id, "CHECKED_IN");
    }
    completeMatch(match.id);

    await login(page, first.email, first.password);
    const review = new ReviewPage(page);
    await review.goto(match.id);
    await expect(review.heading()).toHaveText("Đánh giá kèo");
    await review.rate("Kèo hôm đó thế nào?", "Tốt");
    await review.rate("Host tổ chức thế nào?", "Rất tốt");
    await review.judgeSkill("Đặng Quốc Bảo", "Đúng như hồ sơ");
    await review.tag("Đặng Quốc Bảo", "Thân thiện");
    await review.submit();
    await expect(review.player("Đặng Quốc Bảo")).toContainText("Đã đánh giá", AFTER_ACTION);
  });

  test("TC9 — Negative: a player marked absent cannot review", async ({ page }) => {
    const { host, match, first, second } = await playedMatch(page, { soon: true });
    await recordAttendanceAs(page, host, match.id, (await participationOf(page, first, match.id)).id, "NO_SHOW");
    await recordAttendanceAs(page, host, match.id, (await participationOf(page, second, match.id)).id, "CHECKED_IN");
    completeMatch(match.id);

    await login(page, first.email, first.password);
    const review = new ReviewPage(page);
    await review.goto(match.id);
    await expect(review.note("Chỉ người có mặt ở kèo mới đánh giá được.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Gửi đánh giá" })).toHaveCount(0);
  });
});

test.describe("Trust", () => {
  test("TC10 — Positive: blocking a Host takes their match out of the recommendations", async ({ page }) => {
    const area = uniqueArea();
    const host = await createHost(page, "Lê Minh Khang");
    const match = await createMatch(page, host, await createVenue(page, area), { title: "Kèo của Host bị chặn", feeMinor: 0 });
    const player = await createPlayerIn(page, area);
    await login(page, player.email, player.password);
    const matches = new MatchesPage(page);
    await matches.goto();
    await expect(matches.recommendations()).toContainText(match.title);

    const profile = new PlayerPage(page);
    await profile.goto(host.accountId);
    await profile.block();
    await expect(profile.status()).toContainText("Đã chặn Lê Minh Khang", AFTER_ACTION);
    await matches.goto();
    await expect(matches.recommendations().getByText(match.title)).toHaveCount(0);

    // Self-heal: the block is the test's own, undone so the Host stays reachable.
    await profile.goto(host.accountId);
    await profile.unblock();
    await expect(profile.status()).toContainText("Đã bỏ chặn", AFTER_ACTION);
  });

  test("TC11 — Positive: reporting a player from their profile", async ({ page }) => {
    const target = await createPlayer(page, "Hà Văn Toàn");
    const reporter = await createPlayer(page, "Ngô Thị Lan");
    await login(page, reporter.email, reporter.password);
    const profile = new PlayerPage(page);
    await profile.goto(target.accountId);
    const report = await profile.openReport();
    await report.send("Khai sai trình độ", "Hồ sơ ghi Trung bình nhưng chơi ở mức thi đấu, cả kèo bị lệch.");
    await expect(profile.status()).toContainText("Đã gửi báo cáo", AFTER_ACTION);
  });
});

test.describe("Layout", () => {
  test("TC12 — Boundary: no horizontal scroll at 360px on the room, the review page and a profile", async ({ page }) => {
    const { host, match, first, second } = await playedMatch(page, { soon: true });
    await sendMessageAs(page, second, match.id, "Sân 1 hay sân 2 vậy mọi người? ".repeat(8));
    for (const player of [first, second]) {
      await recordAttendanceAs(page, host, match.id, (await participationOf(page, player, match.id)).id, "CHECKED_IN");
    }
    await page.setViewportSize(VIEWPORTS.mobile);
    await login(page, first.email, first.password);
    const room = new RoomPage(page);
    await room.goto(match.id);
    await expect(room.message("Sân 1 hay sân 2")).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await room.openReport("Sân 1 hay sân 2");
    await expectNoHorizontalOverflow(page);

    completeMatch(match.id);
    await new ReviewPage(page).goto(match.id);
    await expect(page.getByRole("button", { name: "Gửi đánh giá" })).toBeVisible();
    await expectNoHorizontalOverflow(page);

    const profile = new PlayerPage(page);
    await profile.goto(second.accountId);
    await profile.openReport();
    await expectNoHorizontalOverflow(page);
  });

  test("TC13 — Positive: no serious or critical axe violations on the F9 pages", async ({ page, browser }, testInfo) => {
    const { host, match, first, second } = await playedMatch(page, { soon: true });
    await sendMessageAs(page, second, match.id, "Mình đến muộn 5 phút.");
    await login(page, first.email, first.password);
    await new RoomPage(page).goto(match.id);
    await expect(new RoomPage(page).message("Mình đến muộn")).toBeVisible();
    expect(await blockingA11yViolations(page)).toEqual([]);
    await new PlayerPage(page).goto(second.accountId);
    expect(await blockingA11yViolations(page)).toEqual([]);

    const other = await signedIn(browser, testInfo, host);
    try {
      const manage = new ManageMatchPage(other.page);
      await manage.goto(match.id);
      await expect(manage.participant("Vũ Minh Châu").getByRole("button", { name: /^Có mặt/ })).toBeVisible();
      expect(await blockingA11yViolations(other.page)).toEqual([]);
    } finally {
      await other.close();
    }

    for (const player of [first, second]) {
      await recordAttendanceAs(page, host, match.id, (await participationOf(page, player, match.id)).id, "CHECKED_IN");
    }
    completeMatch(match.id);
    await new ReviewPage(page).goto(match.id);
    await expect(page.getByRole("button", { name: "Gửi đánh giá" })).toBeVisible();
    expect(await blockingA11yViolations(page)).toEqual([]);
  });
});
