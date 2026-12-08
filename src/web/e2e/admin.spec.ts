/**
 * The Admin console and "Báo cáo của tôi" (plan F10)
 *
 *   Access      TC1  Negative — A regular player gets "Không tìm thấy trang" (404) on /admin/organizers, and their
 *                              header has no "Quản trị" link
 *               TC2  Positive — The admin's header links "Quản trị"; the admin menu lists the four sections
 *
 *   Organizers  TC3  Positive — The admin finds a pending application in the "Chờ duyệt" queue, approves it with a
 *                              reason after confirming; the applicant can then open "Tạo kèo"
 *               TC4  Negative — Rejecting with no reason is refused: the reason is marked invalid, the application
 *                              stays pending
 *
 *   Accounts    TC5  Positive — Suspending a player after a reason and a confirmation: the panel warns before the
 *                              confirmation and closes after it; the player's open session is sent to the login page
 *                              on the next page they open, with the reason why
 *               TC6  Negative — The admin's own account page offers no state change
 *
 *   Moderation  TC7  Positive — The admin takes a case about a player and records a decision: with nothing to correct,
 *                              the case closes at once ("Đã đóng") and its audit timeline has two lines, oldest first
 *               TC8  Positive — A reported room message is shown on the case, so the admin decides on what was said
 *               TC9  Negative — A decision with no text is refused, and the case stays with the admin
 *
 *   My reports  TC10 Positive — The reporter sees the admin's decision in "Báo cáo của tôi" and appeals it once,
 *                              with a reason; the case goes back to the admins
 *               TC11 Positive — The reported player sees the case about them, without who reported it or what they wrote
 *               TC12 Positive — The decision reaches the reporter as a notification that opens "Báo cáo của tôi"
 *
 *   Venues      TC13 Positive — A draft venue is saved, published (it then shows on /venues for its area), and hidden
 *               TC14 Negative — A draft with no coordinates offers no "Đăng sân" and names what is missing; it stays a draft
 *
 *   Metrics     TC15 Positive — The metrics page shows attendance and the discovery funnel as numbers in tables
 *
 *   Layout      TC16 Boundary — No horizontal scroll at 768px on the queues, an account, a case, the venue form and
 *                              the metrics; nor at 360px on "Báo cáo của tôi"
 *               TC17 Positive — No serious or critical axe violations on those pages
 *
 * Needs the API (TRUSTED_PROXY_CIDRS=127.0.0.0/8) with its outbox worker (decision notifications) and the E2E admin
 * from e2e/support/global-setup.ts. Queues are shared by every test and run and list oldest first, so tests open
 * what they made by id, or page through a queue to a row only they could have made. Each test makes its own
 * players; TC5 puts the suspended account back to active, and TC13 hides the venue it published.
 */
import type { Browser, Page, TestInfo } from "@playwright/test";
import { createPlayer } from "./support/accounts";
import { blockingA11yViolations } from "./support/a11y";
import { expectNoHorizontalOverflow, VIEWPORTS } from "./support/layout";
import {
  adminAccountId,
  adminCredentials,
  applyToOrganize,
  assignCaseAsAdmin,
  caseStatus,
  createHost,
  createMatch,
  createVenue,
  decideCaseAsAdmin,
  joinAs,
  reportAs,
  sendMessageAs,
  setAccountStateAsAdmin,
  uniqueArea,
} from "./support/seed";
import { expect, test } from "./support/test";
import { NotificationsPage } from "./pages/ActivityPages";
import { LoginPage } from "./pages/AuthPages";
import { MatchesPage, VenuesPage } from "./pages/MatchPages";
import {
  AdminAccountPage,
  AdminCasePage,
  AdminFrame,
  AdminMetricsPage,
  AdminOrganizersPage,
  AdminVenueFormPage,
  MyReportsPage,
} from "./pages/AdminPages";

/** A Server Action and the API in one round trip: slow under ten workers (F6). */
const AFTER_ACTION = { timeout: 15_000 };
/** Decision notifications are written by the API's outbox. */
const OUTBOX = { timeout: 30_000 };

async function login(page: Page, account: { email: string; password: string }, next?: string) {
  const login = new LoginPage(page);
  await login.goto(next);
  await login.login(account.email, account.password);
  await page.waitForURL(next ? (url) => url.pathname === next.split("?")[0] : /\/(matches|onboarding)/);
}

/** The admin, signed in on screen at `next` (the admin has no player profile, so never without one). */
async function loginAsAdmin(page: Page, next: string) {
  await login(page, adminCredentials(), next);
}

/** A second person in the same test, in a browser context of their own. */
async function signedIn(browser: Browser, testInfo: TestInfo, account: { email: string; password: string }, next?: string) {
  const context = await browser.newContext({ baseURL: testInfo.project.use.baseURL });
  const page = await context.newPage();
  await login(page, account, next);
  return { page, close: () => context.close() };
}

/** A contact line only this test writes, so its row can be found in a queue shared with every other run. */
function uniqueContact(testInfo: TestInfo): string {
  return `Zalo E2E ${testInfo.workerIndex}-${Date.now()}`;
}

/** One player reports another from their profile; returns both and the case id. */
async function reportedPlayer(page: Page) {
  const reporter = await createPlayer(page, "Vũ Minh Châu");
  const target = await createPlayer(page, "Đặng Quốc Bảo");
  const report = await reportAs(page, reporter, {
    subjectType: "USER",
    subjectId: target.accountId,
    targetActorId: target.accountId,
    reason: "HARASSMENT",
    description: "Nhắn tin khiếm nhã sau trận tối thứ Sáu.",
  });
  return { reporter, target, caseId: report.id };
}

test.describe("Access", () => {
  test("TC1 — Negative: a regular player gets 404 on the admin console and sees no admin link", async ({ page }) => {
    const player = await createPlayer(page, "Phạm Thu Hà");
    await login(page, player);
    const frame = new AdminFrame(page);
    await expect(frame.headerLink()).toHaveCount(0);

    const response = await page.goto("/admin/organizers");
    expect(response?.status()).toBe(404);
    await expect(frame.notFound()).toBeVisible();
    await expect(frame.menu()).toHaveCount(0);
  });

  test("TC2 — Positive: the admin reaches the console from the header and its menu lists the sections", async ({ page }) => {
    await loginAsAdmin(page, "/admin");
    const frame = new AdminFrame(page);
    await expect(frame.headerLink()).toBeVisible();
    for (const section of ["Đơn tổ chức kèo", "Báo cáo vi phạm", "Sân", "Số liệu"]) {
      await expect(frame.menu().getByRole("link", { name: section, exact: true })).toBeVisible();
    }
  });
});

test.describe("Organizers", () => {
  test("TC3 — Positive: the admin approves a pending application and the applicant can create a match", async ({
    page,
    browser,
  }, testInfo) => {
    const applicant = await createPlayer(page, "Lê Minh Khang");
    const contact = uniqueContact(testInfo);
    await applyToOrganize(page, applicant, contact);

    await loginAsAdmin(page, "/admin/organizers");
    const queue = new AdminOrganizersPage(page);
    await queue.filter("Chờ duyệt");
    await expect(queue.currentFilter()).toHaveText("Chờ duyệt");
    await queue.openApplicant(contact);

    const account = new AdminAccountPage(page);
    await expect(account.application()).toContainText("Chờ duyệt");
    await account.approve("Đã tổ chức kèo giao lưu đều đặn ở Phú Thọ.");
    await expect(account.application()).toContainText("Đã duyệt", AFTER_ACTION);

    const other = await signedIn(browser, testInfo, applicant);
    try {
      await other.page.goto("/matches/new");
      await expect(other.page.getByRole("heading", { level: 1 })).toHaveText("Tạo kèo");
    } finally {
      await other.close();
    }
  });

  test("TC4 — Negative: rejecting an application without a reason is refused", async ({ page }) => {
    const applicant = await createPlayer(page, "Trịnh Hoài Nam");
    await applyToOrganize(page, applicant);
    await loginAsAdmin(page, `/admin/accounts/${applicant.accountId}`);
    const account = new AdminAccountPage(page);
    await account.reject("");
    await expect(account.fieldError()).toHaveCount(1);
    await page.reload();
    await expect(account.application()).toContainText("Chờ duyệt");
  });
});

test.describe("Accounts", () => {
  test("TC5 — Positive: a suspended player is signed out on the next page they open", async ({ page, browser }, testInfo) => {
    const player = await createPlayer(page, "Ngô Thanh Tâm");
    const theirs = await signedIn(browser, testInfo, player);
    try {
      await loginAsAdmin(page, `/admin/accounts/${player.accountId}`);
      const account = new AdminAccountPage(page);
      await expect(account.state()).toContainText("Hoạt động");
      await account.changeState("Khóa", "Lừa chuyển khoản cọc ở nhiều kèo, đã xác minh.");
      await expect(account.state()).toContainText("Đã khóa", AFTER_ACTION);
      // The page re-renders in place: the panel must not stay open with the old reason in it.
      await expect(account.stateToggle()).toBeVisible();
      await expect(page.getByRole("textbox", { name: /^Lý do/ })).toHaveCount(0);

      await new MatchesPage(theirs.page).goto();
      await expect(theirs.page).toHaveURL(/\/login/);
      await expect(new LoginPage(theirs.page).status()).toContainText("Phiên đăng nhập đã kết thúc");
    } finally {
      await theirs.close();
      // Self-heal: the account goes back to active (its sessions stay ended; nothing else reuses them).
      await setAccountStateAsAdmin(page, player.accountId, "ACTIVE");
    }
  });

  test("TC6 — Negative: the admin cannot change the state of their own account", async ({ page }) => {
    const self = await adminAccountId(page);
    await loginAsAdmin(page, `/admin/accounts/${self}`);
    const account = new AdminAccountPage(page);
    await expect(account.heading()).toBeVisible();
    await expect(page.getByRole("main").getByRole("button", { name: "Đổi trạng thái", exact: true })).toHaveCount(0);
    await expect(page.getByRole("main")).toContainText("Bạn không thể đổi trạng thái tài khoản của chính mình.");
  });
});

test.describe("Moderation", () => {
  test("TC7 — Positive: take a case, decide and close it; the audit has two lines", async ({ page }) => {
    const { caseId } = await reportedPlayer(page);
    await loginAsAdmin(page, `/admin/moderation/${caseId}`);
    const detail = new AdminCasePage(page);
    await expect(detail.caseStatus()).toHaveText("Mới");
    await expect(detail.auditEntries()).toHaveCount(0);

    await detail.assignToMe();
    await expect(detail.caseStatus()).toHaveText("Đang xử lý", AFTER_ACTION);
    // A player case has nothing to correct afterwards, so the panel offers no "keep open" choice: deciding closes it.
    await detail.decide("Đã nhắc nhở người chơi qua email; tái phạm sẽ bị khóa.", false);
    await expect(detail.caseStatus()).toHaveText("Đã đóng", AFTER_ACTION);

    await expect(detail.auditEntries()).toHaveCount(2);
    await expect(detail.auditEntries().nth(0)).toContainText("Nhận xử lý");
    await expect(detail.auditEntries().nth(1)).toContainText("Ra quyết định");
    await expect(detail.auditEntries().nth(1)).toContainText("Đã nhắc nhở người chơi");
  });

  test("TC8 — Positive: a reported room message is shown on its case", async ({ page }) => {
    const host = await createHost(page, "Lê Minh Khang");
    const venue = await createVenue(page, uniqueArea());
    const match = await createMatch(page, host, venue, { feeMinor: 0 });
    const reporter = await createPlayer(page, "Vũ Minh Châu");
    const sender = await createPlayer(page, "Đặng Quốc Bảo");
    await joinAs(page, reporter, match.id);
    await joinAs(page, sender, match.id);
    const message = await sendMessageAs(page, sender, match.id, "Ai chuyển cọc cho mình qua số lạ này nhé 0999.");
    const report = await reportAs(page, reporter, {
      subjectType: "MESSAGE",
      subjectId: message.id,
      targetActorId: sender.accountId,
      reason: "FRAUD",
      description: "Đòi chuyển cọc sang tài khoản khác với Host.",
    });

    await loginAsAdmin(page, `/admin/moderation/${report.id}`);
    const detail = new AdminCasePage(page);
    await expect(detail.subject()).toContainText("Ai chuyển cọc cho mình qua số lạ này nhé 0999.");
    await expect(detail.subject()).toContainText("Đặng Quốc Bảo");
  });

  test("TC9 — Negative: a decision with no text is refused", async ({ page }) => {
    const { caseId } = await reportedPlayer(page);
    await assignCaseAsAdmin(page, caseId);
    await loginAsAdmin(page, `/admin/moderation/${caseId}`);
    const detail = new AdminCasePage(page);
    await detail.decide("", false);
    await expect(page.getByRole("textbox", { name: /^Quyết định/ })).toHaveAttribute("aria-invalid", "true");
    expect(await caseStatus(page, caseId)).toBe("IN_REVIEW");
  });
});

test.describe("My reports", () => {
  test("TC10 — Positive: the reporter reads the decision and appeals it once", async ({ page }) => {
    const { reporter, caseId } = await reportedPlayer(page);
    await assignCaseAsAdmin(page, caseId);
    await decideCaseAsAdmin(page, caseId, "Chưa đủ bằng chứng để xử lý.", false);

    await login(page, reporter);
    const reports = new MyReportsPage(page);
    await reports.goto();
    await expect(reports.heading()).toHaveText("Báo cáo của tôi");
    const item = reports.item("Chưa đủ bằng chứng để xử lý.");
    await expect(item).toBeVisible();
    await reports.appeal(item, "Mình có ảnh chụp tin nhắn, gửi kèm qua email hỗ trợ.");
    await expect(page.getByRole("main").getByRole("status").filter({ hasText: "Đã gửi kháng nghị" })).toBeFocused(AFTER_ACTION);
    await expect(item).toContainText("Đã có kháng nghị");
    await expect(item.getByRole("button", { name: /^Kháng nghị/ })).toHaveCount(0);
    expect(await caseStatus(page, caseId)).toBe("REOPENED");
  });

  test("TC11 — Positive: the reported player sees the case without the reporter's details", async ({ page }) => {
    const { reporter, target, caseId } = await reportedPlayer(page);
    await assignCaseAsAdmin(page, caseId);
    await decideCaseAsAdmin(page, caseId, "Nhắc nhở lần đầu.", true);

    await login(page, target);
    const reports = new MyReportsPage(page);
    await reports.goto();
    const item = reports.item("Nhắc nhở lần đầu.");
    await expect(item).toBeVisible();
    await expect(item).not.toContainText(reporter.displayName);
    await expect(item).not.toContainText("Nhắn tin khiếm nhã");
  });

  test("TC12 — Positive: the decision reaches the reporter as a notification that opens their reports", async ({ page }) => {
    const { reporter, caseId } = await reportedPlayer(page);
    await assignCaseAsAdmin(page, caseId);
    await decideCaseAsAdmin(page, caseId, "Đã nhắc nhở người chơi.", true);

    await login(page, reporter);
    const notifications = new NotificationsPage(page);
    await expect(async () => {
      await notifications.goto();
      await expect(notifications.item("Admin đã xử lý một báo cáo liên quan đến bạn")).toBeVisible({ timeout: 1_000 });
    }).toPass(OUTBOX);
    await notifications.open("Admin đã xử lý một báo cáo liên quan đến bạn");
    await expect(page).toHaveURL(/\/reports$/);
  });
});

test.describe("Venues", () => {
  test("TC13 — Positive: a draft venue is saved, published to /venues, then hidden", async ({ page }) => {
    const area = uniqueArea();
    await loginAsAdmin(page, "/admin/venues/new");
    const form = new AdminVenueFormPage(page);
    await expect(form.heading()).toHaveText("Thêm sân");
    await form.fill({
      name: "Sân cầu lông Kỳ Hòa",
      address: "16 Lê Hồng Phong",
      area,
      latitude: "10.7626",
      longitude: "106.6667",
      openingHours: "05:00–22:00",
      courts: "Sân A\nSân B",
    });
    await form.save();
    await expect(form.venueStatus()).toHaveText("Nháp", AFTER_ACTION);
    await form.publish();
    await expect(form.venueStatus()).toHaveText("Đã đăng", AFTER_ACTION);

    const venues = new VenuesPage(page);
    await venues.goto(`?area=${encodeURIComponent(area)}`);
    await expect(page.getByRole("main").getByRole("link", { name: "Sân cầu lông Kỳ Hòa", exact: true })).toBeVisible();

    // Self-heal: hidden again, so the venue leaves the public list.
    await page.goBack();
    await form.hide();
    await expect(form.venueStatus()).toHaveText("Đã ẩn", AFTER_ACTION);
    await venues.goto(`?area=${encodeURIComponent(area)}`);
    await expect(page.getByRole("main").getByRole("link", { name: "Sân cầu lông Kỳ Hòa", exact: true })).toHaveCount(0);
  });

  test("TC14 — Negative: a draft with no coordinates offers no publishing and says what is missing", async ({ page }) => {
    await loginAsAdmin(page, "/admin/venues/new");
    const form = new AdminVenueFormPage(page);
    await form.fill({ name: "Sân cầu lông Hoa Lư", address: "2 Đinh Tiên Hoàng", area: uniqueArea(), openingHours: "06:00–21:00" });
    await form.save();
    await expect(form.venueStatus()).toHaveText("Nháp", AFTER_ACTION);
    await expect(form.publishMissing()).toContainText("tọa độ");
    await expect(form.publishButton()).toHaveCount(0);
    await expect(form.venueStatus()).toHaveText("Nháp");
  });
});

test.describe("Metrics", () => {
  test("TC15 — Positive: the metrics page shows attendance and the funnel as numbers", async ({ page }) => {
    await loginAsAdmin(page, "/admin/metrics");
    const metrics = new AdminMetricsPage(page);
    await expect(metrics.heading()).toHaveText("Số liệu");
    for (const label of ["Dự kiến có mặt", "Có mặt", "Vắng", "Phiên tìm kiếm"]) {
      await expect(metrics.value(label)).toHaveText(/^\d[\d.]*$/);
    }
    await expect(page.getByRole("main").locator("canvas, svg[role='img']")).toHaveCount(0);
  });
});

test.describe("Layout", () => {
  test("TC16 — Boundary: no horizontal scroll at 768px on the console, nor at 360px on my reports", async ({ page }) => {
    const { reporter, target, caseId } = await reportedPlayer(page);
    await assignCaseAsAdmin(page, caseId);
    await decideCaseAsAdmin(page, caseId, "Chưa đủ bằng chứng để xử lý. ".repeat(6), false);

    await page.setViewportSize(VIEWPORTS.tablet);
    await loginAsAdmin(page, "/admin/organizers");
    for (const path of ["/admin/organizers", "/admin/moderation", `/admin/moderation/${caseId}`, `/admin/accounts/${target.accountId}`]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expectNoHorizontalOverflow(page);
    }
    for (const path of ["/admin/venues", "/admin/venues/new", "/admin/metrics"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expectNoHorizontalOverflow(page);
    }

    await page.context().clearCookies();
    await page.setViewportSize(VIEWPORTS.mobile);
    await login(page, reporter);
    const reports = new MyReportsPage(page);
    await reports.goto();
    await reports
      .item(/Chưa đủ bằng chứng/)
      .getByRole("button", { name: /^Kháng nghị/ })
      .click();
    await expectNoHorizontalOverflow(page);
  });

  test("TC17 — Positive: no serious or critical axe violations on the admin pages and my reports", async ({ page }) => {
    const { reporter, target, caseId } = await reportedPlayer(page);
    await assignCaseAsAdmin(page, caseId);
    await decideCaseAsAdmin(page, caseId, "Chưa đủ bằng chứng để xử lý.", false);

    await loginAsAdmin(page, "/admin");
    for (const path of [
      "/admin",
      "/admin/organizers",
      "/admin/moderation",
      `/admin/moderation/${caseId}`,
      `/admin/accounts/${target.accountId}`,
      "/admin/venues",
      "/admin/venues/new",
      "/admin/metrics",
    ]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      expect(await blockingA11yViolations(page), path).toEqual([]);
    }

    await page.context().clearCookies();
    await login(page, reporter);
    await new MyReportsPage(page).goto();
    await expect(new MyReportsPage(page).item(/Chưa đủ bằng chứng/)).toBeVisible();
    expect(await blockingA11yViolations(page)).toEqual([]);
  });
});
