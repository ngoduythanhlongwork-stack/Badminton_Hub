/**
 * Free joining, activity and notifications (plan F6)
 *
 *   Join        TC1  Positive — A player joins a free match: "Bạn đã tham gia" (focused) only after the server answers; it is under "Sắp tới"
 *               TC2  Boundary — Double-clicking "Tham gia" takes exactly one place (occupied 1 → 2)
 *               TC3  Negative — Two players race for the last place: one joins, the other sees "Kèo đã đủ người"
 *               TC4  Positive — A match the Host approves: "Xin tham gia" → "Đang chờ Host duyệt", listed under "Sắp tới"
 *               TC5  Negative — An instant match outside the player's level explains why and offers no button
 *               TC6  Positive — A match with a fee shows it and says it goes straight to the Host, before the button (D-33)
 *               TC7  Positive — A guest gets "Đăng nhập để tham gia", which comes back to the match
 *
 *   Cancel      TC8  Positive — Cancelling shows the 6-hour rule, takes a reason, frees the place and moves the match to "Lịch sử"
 *               TC9  Boundary — Under 6 hours before the start, the panel warns that this is a late cancellation
 *               TC10 Negative — "Lý do khác" with no text is refused; the player stays in the match
 *
 *   Notify      TC11 Positive — Joining raises the bell's unread count; opening the notification leads to the match and clears it
 *
 *   Activity    TC12 Positive — The Host finds their match under "Tôi tổ chức" (it opens its management page); each tab is a link in the URL
 *               TC13 Positive — A new player sees an empty state in every tab, with the next step
 *               TC14 Negative — A guest opening /activity or /notifications is sent to log in first
 *
 *   Layout      TC15 Boundary — No horizontal scroll at 360px: a joined match with the cancel panel open, /activity, /notifications
 *               TC16 Positive — No serious or critical axe violations on those pages
 *
 *   Contact     TC17 Positive — Asking to join a match with a fee: "Đang chờ Host duyệt" with the Host's contact; it stays once the Host approves
 *               TC18 Negative — A guest and a player who has not asked get no contact, not even in the page's HTML
 *               TC19 Negative — Once the Host declines, the contact is gone from the page
 *               TC20 Boundary — A 200-character contact without spaces is reached from the top of a 360px page and causes no horizontal scroll; no serious axe violations
 *               TC21 Positive — The Host cancels while a request waits: the player is notified, and reads the reason and the contact
 *
 * Needs the API (TRUSTED_PROXY_CIDRS=127.0.0.0/8, with its outbox worker for notifications), Mailpit,
 * and the E2E admin from e2e/support/global-setup.ts. Every test makes its own Host, venue (in an
 * area of its own), match and players, so runs and parallel workers never share state; seeded
 * matches start in the future and expire on their own.
 */
import type { Browser, Page, TestInfo } from "@playwright/test";
import { createPlayer } from "./support/accounts";
import { blockingA11yViolations } from "./support/a11y";
import { expectNoHorizontalOverflow, VIEWPORTS } from "./support/layout";
import {
  cancelMatch,
  createHost,
  createMatch,
  createVenue,
  decideAs,
  joinAs,
  occupiedPlaces,
  participationOf,
  uniqueArea,
  vietnamTime,
  type Host,
} from "./support/seed";
import { expect, test } from "./support/test";
import { LoginPage } from "./pages/AuthPages";
import { MatchDetailPage } from "./pages/MatchPages";
import { ActivityPage, AppHeader, NotificationsPage } from "./pages/ActivityPages";

/*
 * Assertions right after a join or a cancel wait for a Server Action and the API. On a loaded machine
 * (ten workers hashing passwords at once) that round trip has taken over 5 seconds, so they get longer.
 */
const AFTER_ACTION = { timeout: 15_000 };

async function login(page: Page, email: string, password: string, next?: string) {
  const login = new LoginPage(page);
  await login.goto(next);
  await login.login(email, password);
  await page.waitForURL(next ? (url) => url.pathname === next : /\/matches/);
}

/** A Host, a venue in an area of its own, and one free instant match two days out unless `input` says otherwise. */
async function freeMatch(page: Page, input: Parameters<typeof createMatch>[3] = {}) {
  const host = await createHost(page);
  const venue = await createVenue(page, uniqueArea());
  const match = await createMatch(page, host, venue, { feeMinor: 0, ...input });
  return { host, venue, match };
}

/** A second browser for a second player, sending its own X-Forwarded-For like every test does. */
async function secondBrowser(browser: Browser, testInfo: TestInfo) {
  const context = await browser.newContext({
    baseURL: testInfo.project.use.baseURL,
    extraHTTPHeaders: { "x-forwarded-for": `10.${process.env.E2E_RUN_OCTET ?? 1}.250.${(testInfo.workerIndex % 254) + 1}` },
  });
  return { context, page: await context.newPage() };
}

test.describe("Joining a match", () => {
  test("TC1 — Positive: a player joins a free match and finds it under Sắp tới", async ({ page }) => {
    const { match } = await freeMatch(page, { title: "Đánh đôi miễn phí tối thứ Năm" });
    const player = await createPlayer(page, "Phạm Thu Hà");
    await login(page, player.email, player.password);

    const detail = new MatchDetailPage(page);
    await detail.goto(match.id);
    await expect(detail.joinPanel()).not.toContainText("Bạn đã tham gia");
    await detail.join();
    await expect(detail.joinPanel()).toContainText("Bạn đã tham gia", AFTER_ACTION);
    // Focus follows the outcome, so keyboard and screen reader users hear it.
    await expect(detail.joinPanel().getByText("Bạn đã tham gia", { exact: true })).toBeFocused();
    await expect(detail.fact("Chỗ")).toContainText("2/8");

    const activity = new ActivityPage(page);
    await activity.goto();
    await expect(activity.currentView()).toHaveText("Sắp tới");
    await expect(activity.listedMatch(match.title)).toContainText("Đã tham gia");
  });

  test("TC2 — Boundary: double-clicking Tham gia takes exactly one place", async ({ page }) => {
    const { match } = await freeMatch(page);
    const player = await createPlayer(page, "Đỗ Quang Huy");
    await login(page, player.email, player.password);
    expect(await occupiedPlaces(page, match.id)).toBe(1);

    const detail = new MatchDetailPage(page);
    await detail.goto(match.id);
    await detail.joinButton().dblclick();
    await expect(detail.joinPanel()).toContainText("Bạn đã tham gia", AFTER_ACTION);
    expect(await occupiedPlaces(page, match.id)).toBe(2);
  });

  test("TC3 — Negative: two players race for the last place and one sees Kèo đã đủ người", async ({ page, browser }, testInfo) => {
    // Three accounts and two browsers: more set-up than the other tests.
    test.slow();
    // Capacity 2 and the Host plays: one place left.
    const { match } = await freeMatch(page, { capacity: 2 });
    const first = await createPlayer(page, "Nguyễn Văn An");
    const second = await createPlayer(page, "Trần Bảo Ngọc");
    const other = await secondBrowser(browser, testInfo);
    try {
      await login(page, first.email, first.password);
      await login(other.page, second.email, second.password);
      const panels = [new MatchDetailPage(page), new MatchDetailPage(other.page)];
      await Promise.all(panels.map((panel) => panel.goto(match.id)));
      await Promise.all(panels.map((panel) => panel.join()));

      const texts = await Promise.all(
        panels.map(async (panel) => {
          await expect(panel.joinPanel()).toContainText(/Bạn đã tham gia|Kèo đã đủ người/, AFTER_ACTION);
          return panel.joinPanel().innerText();
        }),
      );
      expect(texts.filter((text) => text.includes("Bạn đã tham gia"))).toHaveLength(1);
      expect(texts.filter((text) => text.includes("Kèo đã đủ người"))).toHaveLength(1);
      expect(await occupiedPlaces(page, match.id)).toBe(2);
    } finally {
      await other.context.close();
    }
  });

  test("TC4 — Positive: a match the Host approves leaves the player waiting", async ({ page }) => {
    const { match } = await freeMatch(page, { title: "Kèo Host duyệt sáng Chủ nhật", joinMode: "APPROVAL_REQUIRED" });
    const player = await createPlayer(page, "Vũ Minh Châu");
    await login(page, player.email, player.password);

    const detail = new MatchDetailPage(page);
    await detail.goto(match.id);
    await expect(detail.joinButton()).toHaveText("Xin tham gia");
    await detail.join();
    await expect(detail.joinPanel()).toContainText("Đang chờ Host duyệt", AFTER_ACTION);
    expect(await occupiedPlaces(page, match.id)).toBe(1);

    const activity = new ActivityPage(page);
    await activity.goto("upcoming");
    await expect(activity.listedMatch(match.title)).toContainText("Chờ Host duyệt");
  });

  test("TC5 — Negative: an instant match outside the player's level explains why", async ({ page }) => {
    const { match } = await freeMatch(page, { minLevel: 5, maxLevel: 6 });
    const player = await createPlayer(page, "Lý Gia Bảo"); // Trung bình (3)
    await login(page, player.email, player.password);

    const detail = new MatchDetailPage(page);
    await detail.goto(match.id);
    await expect(detail.joinPanel()).toContainText("Kèo này dành cho trình độ Khá – Thi đấu");
    await expect(detail.joinButton()).toHaveCount(0);
  });

  test("TC6 — Positive: a match with a fee says it goes straight to the Host, then the button", async ({ page }) => {
    const { match } = await freeMatch(page, { feeMinor: 80000 });
    const player = await createPlayer(page, "Hồ Thanh Tâm");
    await login(page, player.email, player.password);

    const detail = new MatchDetailPage(page);
    await detail.goto(match.id);
    await expect(detail.joinPanel()).toContainText("80.000");
    await expect(detail.joinPanel()).toContainText("Trả trực tiếp cho Host. Badminton Hub không giữ hay xác nhận tiền.");
    await expect(detail.joinButton()).toHaveText("Tham gia");
  });

  test("TC7 — Positive: a guest is asked to log in and comes back to the match", async ({ page }) => {
    const { match } = await freeMatch(page);
    const player = await createPlayer(page, "Mai Phương Thảo");

    const detail = new MatchDetailPage(page);
    await detail.goto(match.id);
    await detail.joinPanel().getByRole("link", { name: "Đăng nhập để tham gia" }).click();
    await expect(page).toHaveURL(new RegExp(`/login\\?next=%2Fmatches%2F${match.id}$`));
    await new LoginPage(page).login(player.email, player.password);
    await page.waitForURL((url) => url.pathname === `/matches/${match.id}`);
    await expect(detail.joinButton()).toHaveText("Tham gia");
  });
});

test.describe("The Host's contact", () => {
  const CONTACT = "0900 333 444 (Zalo Khang)";

  test("TC17 — Positive: it appears with the request and stays once the Host approves", async ({ page }) => {
    const { host, match } = await freeMatch(page, { feeMinor: 80000, joinMode: "APPROVAL_REQUIRED", hostContact: CONTACT });
    const player = await createPlayer(page, "Đoàn Minh Quân");
    await login(page, player.email, player.password);

    const detail = new MatchDetailPage(page);
    await detail.goto(match.id);
    await expect(detail.joinPanel()).toContainText("Trả trực tiếp cho Host");
    await detail.join();
    await expect(detail.joinPanel()).toContainText("Đang chờ Host duyệt", AFTER_ACTION);
    await expect(detail.contact()).toContainText(CONTACT);
    await expect(detail.contact().getByRole("link", { name: "Gọi" })).toHaveAttribute("href", "tel:0900333444");

    await decideAs(page, host, match.id, (await participationOf(page, player, match.id)).id, "approve");
    await page.reload();
    await expect(detail.joinPanel()).toContainText("Bạn đã tham gia");
    await expect(detail.contact()).toContainText(CONTACT);
  });

  test("TC18 — Negative: a guest and a player who has not asked never receive it", async ({ page }) => {
    const { match } = await freeMatch(page, { joinMode: "APPROVAL_REQUIRED", hostContact: CONTACT });
    const player = await createPlayer(page, "Hà Kiều Trang");
    const detail = new MatchDetailPage(page);

    await detail.goto(match.id);
    await expect(detail.joinPanel()).toContainText("Đăng nhập để tham gia");
    expect(await page.content()).not.toContain("0900 333 444");

    await login(page, player.email, player.password);
    await detail.goto(match.id);
    await expect(detail.joinButton()).toBeVisible();
    expect(await page.content()).not.toContain("0900 333 444");
  });

  test("TC19 — Negative: it is gone once the Host declines the request", async ({ page }) => {
    const { host, match } = await freeMatch(page, { joinMode: "APPROVAL_REQUIRED", hostContact: CONTACT });
    const player = await createPlayer(page, "Ngô Bảo Long");
    await joinAs(page, player, match.id);
    await login(page, player.email, player.password);
    const detail = new MatchDetailPage(page);
    await detail.goto(match.id);
    await expect(detail.contact()).toContainText(CONTACT);

    await decideAs(page, host, match.id, (await participationOf(page, player, match.id)).id, "reject");
    await page.reload();
    await expect(detail.joinPanel()).toContainText("Host đã từ chối yêu cầu của bạn");
    expect(await page.content()).not.toContain("0900 333 444");
  });

  test("TC20 — Boundary: a 200-character contact without spaces fits a 360px screen", async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.mobile);
    const { match } = await freeMatch(page, { joinMode: "APPROVAL_REQUIRED", hostContact: `zalo.me/${"g".repeat(192)}` });
    const player = await createPlayer(page, "Lưu Gia Hân");
    await joinAs(page, player, match.id);
    await login(page, player.email, player.password);
    const detail = new MatchDetailPage(page);
    await detail.goto(match.id);
    await expect(detail.contact()).toBeVisible();
    await detail.contactJump().click();
    await expect(detail.contact()).toBeInViewport();
    await expectNoHorizontalOverflow(page);
    expect(await blockingA11yViolations(page)).toEqual([]);
  });
});

test.describe("The Host cancels", () => {
  test("TC21 — Positive: a player still waiting is told, and reads why", async ({ page }) => {
    const { host, match } = await freeMatch(page, { joinMode: "APPROVAL_REQUIRED" });
    const player = await createPlayer(page, "Triệu Hoài An");
    await joinAs(page, player, match.id);
    await cancelMatch(page, host, match.id);
    await login(page, player.email, player.password);

    // The API writes the notification from its outbox, a moment after the cancellation.
    const notifications = new NotificationsPage(page);
    await expect(async () => {
      await notifications.goto();
      await expect(notifications.item("Host đã hủy kèo")).toContainText("Chưa đọc", { timeout: 2_000 });
    }).toPass({ timeout: 30_000 });
    await notifications.open("Host đã hủy kèo");
    await page.waitForURL((url) => url.pathname === `/matches/${match.id}`);
    const cancelled = page.getByRole("region", { name: "Kèo đã bị hủy" });
    await expect(cancelled).toContainText("Lý do Host đưa ra: Sân báo bảo trì");
    await expect(cancelled.getByTestId("host-contact")).toBeVisible();
  });
});

test.describe("Cancelling", () => {
  test("TC8 — Positive: cancelling with a reason frees the place and moves the match to Lịch sử", async ({ page }) => {
    const { match } = await freeMatch(page, { title: "Kèo sẽ hủy tham gia" });
    const player = await createPlayer(page, "Cao Đức Thịnh");
    await login(page, player.email, player.password);

    const detail = new MatchDetailPage(page);
    await detail.goto(match.id);
    await detail.join();
    await expect(detail.joinPanel()).toContainText("Bạn đã tham gia", AFTER_ACTION);
    await detail.openCancel();
    await expect(detail.joinPanel()).toContainText("ít nhất 6 tiếng");
    await expect(detail.joinPanel()).not.toContainText("hủy muộn và");
    await detail.confirmCancel("Bận việc đột xuất");
    await expect(detail.joinPanel()).toContainText("Bạn đã hủy tham gia kèo này", AFTER_ACTION);
    await expect(detail.joinPanel().getByText(/^Bạn đã hủy tham gia kèo này/)).toBeFocused();
    await expect(detail.joinButton()).toHaveText("Tham gia");
    expect(await occupiedPlaces(page, match.id)).toBe(1);

    const activity = new ActivityPage(page);
    await activity.goto("upcoming");
    await expect(activity.listedMatch(match.title)).toHaveCount(0);
    await activity.show("Lịch sử");
    await expect(page).toHaveURL(/\/activity\?view=history$/);
    await expect(activity.listedMatch(match.title)).toContainText("Đã hủy tham gia");
  });

  test("TC9 — Boundary: under 6 hours before the start the panel warns of a late cancellation", async ({ page }) => {
    const soon = new Date(Math.ceil((Date.now() + 3 * 3_600_000) / 60_000) * 60_000);
    const { match } = await freeMatch(page, { startAt: soon, minutes: 90 });
    const player = await createPlayer(page, "Tạ Hoàng Long");
    await login(page, player.email, player.password);

    const detail = new MatchDetailPage(page);
    await detail.goto(match.id);
    await detail.join();
    await expect(detail.joinPanel()).toContainText("Bạn đã tham gia", AFTER_ACTION);
    await detail.openCancel();
    await expect(detail.joinPanel()).toContainText("Kèo bắt đầu trong chưa đầy 6 tiếng");
    await expect(detail.joinPanel()).toContainText("hủy muộn");
  });

  test("TC10 — Negative: Lý do khác with no text is refused and the player stays in", async ({ page }) => {
    const { match } = await freeMatch(page);
    const player = await createPlayer(page, "Kiều Anh Thư");
    await login(page, player.email, player.password);

    const detail = new MatchDetailPage(page);
    await detail.goto(match.id);
    await detail.join();
    await expect(detail.joinPanel()).toContainText("Bạn đã tham gia", AFTER_ACTION);
    await detail.openCancel();
    await detail.confirmCancel("Lý do khác", "   ");
    await expect(detail.joinPanel().getByText("Nhập lý do hủy.")).toBeVisible();
    await page.reload();
    await expect(detail.joinPanel()).toContainText("Bạn đã tham gia", AFTER_ACTION);
    expect(await occupiedPlaces(page, match.id)).toBe(2);
  });
});

test.describe("Notifications", () => {
  test("TC11 — Positive: joining raises the bell, opening the notification clears it", async ({ page }) => {
    const { match } = await freeMatch(page);
    const player = await createPlayer(page, "Lâm Ngọc Diệp");
    await login(page, player.email, player.password);
    const header = new AppHeader(page);
    await expect(header.bell()).toHaveAccessibleName("Thông báo");

    const detail = new MatchDetailPage(page);
    await detail.goto(match.id);
    await detail.join();
    await expect(detail.joinPanel()).toContainText("Bạn đã tham gia", AFTER_ACTION);

    // The API writes the notification from its outbox, a moment after the join.
    await expect(async () => {
      await page.reload();
      await expect(header.bell()).toHaveAccessibleName("Thông báo, 1 chưa đọc", { timeout: 2_000 });
    }).toPass({ timeout: 30_000 });

    await header.bell().click();
    const notifications = new NotificationsPage(page);
    await expect(page).toHaveURL(/\/notifications$/);
    await expect(notifications.item("Đã xác nhận tham gia")).toContainText("Chưa đọc");
    await notifications.open("Đã xác nhận tham gia");
    await page.waitForURL((url) => url.pathname === `/matches/${match.id}`);
    await expect(header.bell()).toHaveAccessibleName("Thông báo");

    await notifications.goto();
    await expect(notifications.item("Đã xác nhận tham gia")).not.toContainText("Chưa đọc");
  });
});

test.describe("Activity", () => {
  test("TC12 — Positive: the Host finds their match under Tôi tổ chức", async ({ page }) => {
    const host: Host = await createHost(page, "Ông Thế Vinh");
    const venue = await createVenue(page, uniqueArea());
    const match = await createMatch(page, host, venue, { title: "Kèo tôi tổ chức tối thứ Sáu", feeMinor: 0, startAt: vietnamTime(3, 19) });
    await login(page, host.email, host.password);

    const activity = new ActivityPage(page);
    await new AppHeader(page).activity().click();
    await expect(page).toHaveURL(/\/activity$/);
    await activity.show("Tôi tổ chức");
    await expect(page).toHaveURL(/\/activity\?view=hosted$/);
    await expect(activity.currentView()).toHaveText("Tôi tổ chức");
    await expect(activity.listedMatch(match.title)).toContainText("Đang nhận người");
    // The Host's row opens the match's management page (F7), which links back to the public page.
    await activity.listedMatch(match.title).getByRole("link", { name: match.title }).click();
    await page.waitForURL((url) => url.pathname === `/matches/${match.id}/manage`);
    await page.getByRole("link", { name: "Trang kèo" }).click();
    await page.waitForURL((url) => url.pathname === `/matches/${match.id}`);
    await expect(new MatchDetailPage(page).joinPanel()).toContainText("Bạn là Host của kèo này");
  });

  test("TC13 — Positive: a new player sees an empty state with the next step in every tab", async ({ page }) => {
    const player = await createPlayer(page, "Quách Tuệ Nhi");
    await login(page, player.email, player.password);

    const activity = new ActivityPage(page);
    await activity.goto("upcoming");
    await expect(activity.emptyState()).toContainText("Bạn chưa có kèo nào sắp tới");
    await expect(activity.emptyState().getByRole("link", { name: "Tìm kèo" })).toBeVisible();
    await activity.show("Lịch sử");
    await expect(activity.emptyState()).toContainText("Chưa có kèo nào đã qua");
    await activity.show("Tôi tổ chức");
    await expect(activity.emptyState()).toContainText("Bạn chưa tổ chức kèo nào");

    const notifications = new NotificationsPage(page);
    await notifications.goto();
    await expect(notifications.emptyState()).toContainText("Chưa có thông báo nào");
  });

  test("TC14 — Negative: a guest is sent to log in before activity or notifications", async ({ page }) => {
    await page.goto("/activity?view=history");
    await expect(page).toHaveURL(/\/login\?next=%2Factivity%3Fview%3Dhistory$/);
    await page.goto("/notifications");
    await expect(page).toHaveURL(/\/login\?next=%2Fnotifications$/);
  });
});

test.describe("Layout", () => {
  test.use({ viewport: VIEWPORTS.mobile });

  test("TC15 — Boundary: no horizontal scroll at 360px on the joined match, /activity and /notifications", async ({ page }) => {
    const { match } = await freeMatch(page, {
      title: "Giao lưu đánh đôi nam nữ cuối tuần ở Phú Thọ cho người mới chơi và trung bình, đổi cặp liên tục sau mỗi set",
    });
    const player = await createPlayer(page, "Nguyễn Hoàng Bảo Khánh Ngọc");
    await login(page, player.email, player.password);

    const detail = new MatchDetailPage(page);
    await detail.goto(match.id);
    await detail.join();
    await expect(detail.joinPanel()).toContainText("Bạn đã tham gia", AFTER_ACTION);
    await detail.openCancel();
    await expectNoHorizontalOverflow(page);
    await expect(new AppHeader(page).bell()).toBeVisible();
    await expect(new AppHeader(page).activity()).toBeVisible();

    const activity = new ActivityPage(page);
    await activity.goto("upcoming");
    await expect(activity.listedMatch(match.title)).toBeVisible();
    await expectNoHorizontalOverflow(page);

    await new NotificationsPage(page).goto();
    await expectNoHorizontalOverflow(page);
  });

  test("TC16 — Positive: no serious or critical axe violations on the join panel, /activity and /notifications", async ({ page }) => {
    const { match } = await freeMatch(page);
    const player = await createPlayer(page, "Phan Nhật Minh");
    await login(page, player.email, player.password);

    const detail = new MatchDetailPage(page);
    await detail.goto(match.id);
    expect(await blockingA11yViolations(page)).toEqual([]);
    await detail.join();
    await expect(detail.joinPanel()).toContainText("Bạn đã tham gia", AFTER_ACTION);
    await detail.openCancel();
    expect(await blockingA11yViolations(page)).toEqual([]);

    await new ActivityPage(page).goto("upcoming");
    expect(await blockingA11yViolations(page)).toEqual([]);
    await new NotificationsPage(page).goto();
    expect(await blockingA11yViolations(page)).toEqual([]);
  });
});
