/**
 * Host: organizer application, match authoring and participant management (plan F7)
 *
 *   Organizer   TC1  Positive — A player without the right to publish is sent from /matches/new to /profile/organizer, applies, and sees the pending application
 *               TC2  Negative — An application without a reason is refused before it is sent
 *               TC3  Positive — A rejected application shows the Admin's reason and lets the player apply again
 *               TC4  Positive — An approved organizer gets "Tạo kèo", which opens the match form
 *
 *   Authoring   TC5  Positive — The Host picks a venue by area, fills the form and saves a draft: "Nháp", seen by nobody else
 *               TC6  Positive — The Host edits the draft and publishes it: it opens, the Host's own place counts, players find it
 *               TC7  Negative — An end before the start, no court attestation, or no contact is refused and saves nothing
 *               TC8  Boundary — A published match keeps its details; capacity cannot drop below the places taken
 *
 *   Managing    TC9  Positive — From the match page to "Quản lý kèo"; approving a request puts the player in the match
 *               TC10 Positive — Rejecting a request with a preset reason: the player reads that reason
 *               TC11 Positive — Removing a joined player with the Host's own words: the row moves, the player reads them
 *               TC12 Positive — Cancelling the match says who will be told, then the match shows "Đã hủy" and offers no actions
 *               TC13 Negative — Another account cannot manage or edit the match (not found)
 *               TC14 Positive — "Tôi tổ chức" offers "Tạo kèo" and labels a draft, which opens its management page
 *
 *   Layout      TC15 Boundary — No horizontal scroll at 360px: /profile/organizer, the match form, management with a reason panel open
 *               TC16 Positive — No serious or critical axe violations on those pages
 *
 * Needs the API (TRUSTED_PROXY_CIDRS=127.0.0.0/8) and the E2E admin from e2e/support/global-setup.ts,
 * which approves or rejects applications through the API (the Admin screens arrive in F10). Every test
 * makes its own accounts, venue (in an area of its own) and matches, so runs never share state.
 */
import type { Page } from "@playwright/test";
import { createPlayer } from "./support/accounts";
import { blockingA11yViolations } from "./support/a11y";
import { expectNoHorizontalOverflow, VIEWPORTS } from "./support/layout";
import {
  applyToOrganize,
  createHost,
  createMatch,
  createVenue,
  joinAs,
  occupiedPlaces,
  reviewApplication,
  uniqueArea,
  vietnamTime,
} from "./support/seed";
import { expect, test } from "./support/test";
import { LoginPage } from "./pages/AuthPages";
import { ActivityPage } from "./pages/ActivityPages";
import { MatchDetailPage, MatchesPage } from "./pages/MatchPages";
import { DEFAULT_DETAILS, ManageMatchPage, MatchFormPage, OrganizerPage } from "./pages/HostPages";

/** A Server Action and the API in one round trip; under ten workers that has taken over 5 seconds (F6). */
const AFTER_ACTION = { timeout: 15_000 };

async function login(page: Page, email: string, password: string, next?: string) {
  const login = new LoginPage(page);
  await login.goto(next);
  await login.login(email, password);
  await page.waitForURL(next ? (url) => url.pathname === next : /\/matches/);
}

/** "2026-12-10": the date in Vietnam `days` from today, as a date input takes it. */
function vietnamDate(days: number): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(vietnamTime(days, 12));
}

/** A Host, a venue in an area of its own, and a free published match; `joinMode` decides how players get in. */
async function hostedMatch(page: Page, input: Parameters<typeof createMatch>[3] = {}) {
  const host = await createHost(page, "Lê Minh Khang");
  const venue = await createVenue(page, uniqueArea());
  const match = await createMatch(page, host, venue, { feeMinor: 0, ...input });
  return { host, venue, match };
}

/** The Host draws up a draft through the screens and lands on its management page. */
async function draftThroughForm(page: Page, area: string, venueName: string, title: string) {
  const form = new MatchFormPage(page);
  await form.gotoNew();
  await form.chooseVenue(area, venueName);
  await form.fill({ ...DEFAULT_DETAILS, title, date: vietnamDate(3) });
  await form.saveDraft();
  await page.waitForURL(/\/matches\/[0-9a-f-]{36}\/manage(\?|$)/, AFTER_ACTION);
  return new URL(page.url()).pathname.split("/")[2];
}

test.describe("Organizer application", () => {
  test("TC1 — Positive: a player applies to organize and sees the application waiting", async ({ page }) => {
    const player = await createPlayer(page, "Hồ Gia Bảo");
    await login(page, player.email, player.password);

    await page.goto("/matches/new");
    await expect(page).toHaveURL(/\/profile\/organizer$/);
    const organizer = new OrganizerPage(page);
    await expect(organizer.status()).toContainText("Bạn chưa gửi đơn");
    await organizer.apply("Tôi tổ chức kèo đôi cho nhóm văn phòng mỗi tối thứ Năm.", "Zalo 0901 234 567");
    await expect(organizer.status()).toContainText("Đơn đang chờ Admin duyệt", AFTER_ACTION);
    await expect(organizer.status()).toContainText("Tôi tổ chức kèo đôi cho nhóm văn phòng mỗi tối thứ Năm.");
    await expect(organizer.status()).toContainText("Zalo 0901 234 567");
    await expect(page.getByRole("button", { name: "Gửi đơn" })).toHaveCount(0);
  });

  test("TC2 — Negative: an application without a reason is refused before it is sent", async ({ page }) => {
    const player = await createPlayer(page, "Mai Thanh Tâm");
    await login(page, player.email, player.password);

    const organizer = new OrganizerPage(page);
    await organizer.goto();
    await organizer.apply("   ", "Zalo 0901 234 567");
    await expect(organizer.field("Vì sao bạn muốn tổ chức kèo")).toHaveAccessibleDescription(/Cho Admin biết bạn định tổ chức kèo thế nào/);
    await expect(organizer.field("Vì sao bạn muốn tổ chức kèo")).toBeFocused();
    await page.reload();
    await expect(organizer.status()).toContainText("Bạn chưa gửi đơn");
  });

  test("TC3 — Positive: a rejected application shows the Admin's reason and can be sent again", async ({ page }) => {
    const player = await createPlayer(page, "Đinh Khánh Linh");
    await applyToOrganize(page, player);
    await reviewApplication(page, player, "REJECTED", "Cần thêm số điện thoại để Admin xác minh.");
    await login(page, player.email, player.password);

    const organizer = new OrganizerPage(page);
    await organizer.goto();
    await expect(organizer.status()).toContainText("Đơn chưa được duyệt");
    await expect(organizer.status()).toContainText("Cần thêm số điện thoại để Admin xác minh.");
    await organizer.apply("Tổ chức kèo giao lưu cuối tuần ở Quận 10.", "Điện thoại 0901 234 567");
    await expect(organizer.status()).toContainText("Đơn đang chờ Admin duyệt", AFTER_ACTION);
  });

  test("TC4 — Positive: an approved organizer gets Tạo kèo, which opens the match form", async ({ page }) => {
    const host = await createHost(page, "Tạ Quốc Việt");
    await login(page, host.email, host.password);

    const organizer = new OrganizerPage(page);
    await organizer.goto();
    await expect(organizer.status()).toContainText("Bạn có thể tổ chức kèo");
    await organizer.createMatchLink().click();
    await expect(page).toHaveURL(/\/matches\/new$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Tạo kèo");
    await expect(page.getByRole("combobox", { name: "Khu vực" })).toBeVisible();
  });
});

test.describe("Creating and publishing a match", () => {
  test("TC5 — Positive: the Host saves a draft that nobody else can see", async ({ page, browser }, testInfo) => {
    const host = await createHost(page, "Lê Minh Khang");
    const venue = await createVenue(page, uniqueArea(), "Sân cầu lông Kỳ Hòa");
    await login(page, host.email, host.password);

    const matchId = await draftThroughForm(page, venue.area, venue.name, "Nháp kèo đôi tối thứ Sáu");
    const manage = new ManageMatchPage(page);
    await expect(manage.title()).toHaveText("Nháp kèo đôi tối thứ Sáu");
    await expect(manage.state()).toContainText("Nháp");
    await expect(manage.state()).toContainText("Chỉ bạn thấy kèo này");
    await expect(page.getByTestId("match-facts")).toContainText("Sân cầu lông Kỳ Hòa");
    await expect(page.getByTestId("match-facts")).toContainText("19:00–21:00");

    // Nobody else finds it: not in the list of its area, not at its address.
    const guest = await browser.newContext({ baseURL: testInfo.project.use.baseURL });
    try {
      const other = await guest.newPage();
      await other.goto(`/matches?area=${encodeURIComponent(venue.area)}`);
      await expect(new MatchesPage(other).emptyMessage()).toBeVisible();
      await other.goto(`/matches/${matchId}`);
      await expect(other.getByRole("heading", { level: 1 })).toHaveText("Không tìm thấy kèo");
    } finally {
      await guest.close();
    }
  });

  test("TC6 — Positive: the Host edits the draft and publishes it for players to find", async ({ page }) => {
    const host = await createHost(page, "Lê Minh Khang");
    const venue = await createVenue(page, uniqueArea());
    await login(page, host.email, host.password);
    const matchId = await draftThroughForm(page, venue.area, venue.name, "Kèo nháp chưa đặt tên hay");

    const manage = new ManageMatchPage(page);
    await manage.editLink().click();
    await page.waitForURL((url) => url.pathname === `/matches/${matchId}/edit`);
    const form = new MatchFormPage(page);
    await form.fill({ title: "Đánh đôi giao lưu tối thứ Sáu" });
    await form.saveDraft();
    await page.waitForURL((url) => url.pathname === `/matches/${matchId}/manage`, AFTER_ACTION);
    await expect(manage.title()).toHaveText("Đánh đôi giao lưu tối thứ Sáu");

    await manage.publish();
    await expect(manage.state()).toContainText("Đang nhận người", AFTER_ACTION);
    await expect(manage.state()).toContainText("1/8");
    expect(await occupiedPlaces(page, matchId)).toBe(1);

    await page.goto(`/matches?area=${encodeURIComponent(venue.area)}`);
    await expect(new MatchesPage(page).listedMatch("Đánh đôi giao lưu tối thứ Sáu")).toBeVisible();
  });

  test("TC7 — Negative: an end before the start, no court attestation or no contact saves nothing", async ({ page }) => {
    const host = await createHost(page, "Lê Minh Khang");
    const venue = await createVenue(page, uniqueArea());
    await login(page, host.email, host.password);

    const form = new MatchFormPage(page);
    await form.gotoNew();
    await form.chooseVenue(venue.area, venue.name);
    await form.fill({ ...DEFAULT_DETAILS, date: vietnamDate(3), start: "21:00", end: "19:00", attest: false, contact: "" });
    await form.saveDraft();
    await expect(page.getByLabel("Kết thúc", { exact: true })).toHaveAccessibleDescription("Giờ kết thúc phải sau giờ bắt đầu.");
    await expect(form.form()).toContainText("Xác nhận bạn đã đặt sân trước khi lưu.");
    await expect(form.field("textbox", "Liên hệ của bạn")).toHaveAttribute("aria-invalid", "true");
    await expect(page).toHaveURL(/\/matches\/new\?venue=/);

    const activity = new ActivityPage(page);
    await activity.goto("hosted");
    await expect(activity.emptyState()).toBeVisible();
  });

  test("TC8 — Boundary: a published match changes only description, capacity and contact, never below the places taken", async ({
    page,
  }) => {
    const { host, match } = await hostedMatch(page, { capacity: 4 });
    const player = await createPlayer(page, "Phạm Thu Hà");
    await joinAs(page, player, match.id);
    expect(await occupiedPlaces(page, match.id)).toBe(2);
    await login(page, host.email, host.password);

    const form = new MatchFormPage(page);
    await form.gotoEdit(match.id);
    await expect(form.form()).toContainText("Kèo đã đăng chỉ sửa được mô tả, số chỗ và liên hệ của bạn.");
    await expect(form.field("textbox", "Tên kèo")).toHaveCount(0);
    await form.updatePublished("Đổi sang đánh xoay vòng, mỗi người 3 set.", 1);
    await expect(form.field("spinbutton", "Số người tối đa")).toHaveAccessibleDescription(/ít nhất 2/);

    await form.updatePublished("Đổi sang đánh xoay vòng, mỗi người 3 set.", 6);
    await page.waitForURL((url) => url.pathname === `/matches/${match.id}/manage`, AFTER_ACTION);
    const detail = new MatchDetailPage(page);
    await detail.goto(match.id);
    await expect(detail.fact("Chỗ")).toContainText("2/6");
    await expect(detail.text("Đổi sang đánh xoay vòng, mỗi người 3 set.")).toBeVisible();
  });
});

test.describe("Managing participants", () => {
  test("TC9 — Positive: from the match page, the Host approves a request and the player is in", async ({ page, browser }, testInfo) => {
    const { host, match } = await hostedMatch(page, { joinMode: "APPROVAL_REQUIRED", title: "Kèo Host duyệt tối thứ Ba" });
    const player = await createPlayer(page, "Vũ Minh Châu");
    await joinAs(page, player, match.id);
    await login(page, host.email, host.password);

    const detail = new MatchDetailPage(page);
    await detail.goto(match.id);
    await detail.manageLink().click();
    await page.waitForURL((url) => url.pathname === `/matches/${match.id}/manage`);
    const manage = new ManageMatchPage(page);
    await expect(manage.group("Chờ duyệt")).toContainText("Vũ Minh Châu");
    await manage.approve("Vũ Minh Châu");
    await expect(manage.group("Đã tham gia")).toContainText("Vũ Minh Châu", AFTER_ACTION);
    await expect(manage.group("Chờ duyệt")).toHaveCount(0);

    const other = await browser.newContext({ baseURL: testInfo.project.use.baseURL });
    try {
      const playerPage = await other.newPage();
      await login(playerPage, player.email, player.password);
      const theirs = new MatchDetailPage(playerPage);
      await theirs.goto(match.id);
      await expect(theirs.joinPanel()).toContainText("Bạn đã tham gia");
    } finally {
      await other.close();
    }
  });

  test("TC10 — Positive: rejecting a request with a preset reason tells the player that reason", async ({ page, browser }, testInfo) => {
    const { host, match } = await hostedMatch(page, { joinMode: "APPROVAL_REQUIRED" });
    const player = await createPlayer(page, "Trịnh Hải Yến");
    await joinAs(page, player, match.id);
    await login(page, host.email, host.password);

    const manage = new ManageMatchPage(page);
    await manage.goto(match.id);
    await manage.decline("Trịnh Hải Yến", "Từ chối", "Trình độ chưa hợp với kèo này");
    await expect(manage.notice()).toContainText("Đã từ chối yêu cầu", AFTER_ACTION);
    await manage.showLeft();
    await expect(manage.group("Đã rời hoặc không nhận")).toContainText("Trịnh Hải Yến");

    const other = await browser.newContext({ baseURL: testInfo.project.use.baseURL });
    try {
      const playerPage = await other.newPage();
      await login(playerPage, player.email, player.password);
      const theirs = new MatchDetailPage(playerPage);
      await theirs.goto(match.id);
      await expect(theirs.joinPanel()).toContainText("Trình độ chưa hợp với kèo này");
    } finally {
      await other.close();
    }
  });

  test("TC11 — Positive: removing a joined player with the Host's own words", async ({ page, browser }, testInfo) => {
    const { host, match } = await hostedMatch(page);
    const player = await createPlayer(page, "Lương Thế Nam");
    await joinAs(page, player, match.id);
    await login(page, host.email, host.password);

    const manage = new ManageMatchPage(page);
    await manage.goto(match.id);
    await expect(manage.group("Đã tham gia")).toContainText("Lương Thế Nam");
    await manage.decline("Lương Thế Nam", "Mời ra", "Lý do khác", "Sân chỉ còn đủ chỗ cho 4 người.");
    // The notice names who was removed and takes focus: the button pressed left with its row.
    await expect(manage.notice()).toContainText("Đã mời Lương Thế Nam ra khỏi kèo", AFTER_ACTION);
    await expect(manage.notice()).toBeFocused();
    await manage.showLeft();
    await expect(manage.group("Đã rời hoặc không nhận")).toContainText("Lương Thế Nam");
    expect(await occupiedPlaces(page, match.id)).toBe(1);

    const other = await browser.newContext({ baseURL: testInfo.project.use.baseURL });
    try {
      const playerPage = await other.newPage();
      await login(playerPage, player.email, player.password);
      const theirs = new MatchDetailPage(playerPage);
      await theirs.goto(match.id);
      await expect(theirs.joinPanel()).toContainText("Sân chỉ còn đủ chỗ cho 4 người.");
    } finally {
      await other.close();
    }
  });

  test("TC12 — Positive: cancelling the match says who will be told, then nothing is left to manage", async ({ page }) => {
    const { host, match } = await hostedMatch(page);
    await joinAs(page, await createPlayer(page, "Kiều Anh Thư"), match.id);
    await login(page, host.email, host.password);

    const manage = new ManageMatchPage(page);
    await manage.goto(match.id);
    await manage.openCancel();
    await expect(manage.cancelPanel()).toContainText("1 người chơi đã tham gia hoặc đang chờ duyệt sẽ nhận thông báo kèo bị hủy");
    await manage.confirmCancel("Không đặt được sân");
    await expect(manage.state()).toContainText("Đã hủy", AFTER_ACTION);
    await expect(page.getByRole("button", { name: /^(Duyệt|Từ chối|Mời ra|Hủy kèo)$/ })).toHaveCount(0);

    const detail = new MatchDetailPage(page);
    await detail.goto(match.id);
    await expect(detail.status("Đã hủy")).toBeVisible();
  });

  test("TC13 — Negative: another account cannot manage or edit the match", async ({ page }) => {
    const { match } = await hostedMatch(page);
    const other = await createHost(page, "Châu Ngọc Hân");
    await login(page, other.email, other.password);

    await page.goto(`/matches/${match.id}/manage`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Không tìm thấy kèo");
    await page.goto(`/matches/${match.id}/edit`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Không tìm thấy kèo");
  });

  test("TC14 — Positive: Tôi tổ chức offers Tạo kèo and opens a draft's management page", async ({ page }) => {
    const host = await createHost(page, "Lê Minh Khang");
    const venue = await createVenue(page, uniqueArea());
    await login(page, host.email, host.password);
    const matchId = await draftThroughForm(page, venue.area, venue.name, "Nháp kèo sáng Chủ nhật");

    const activity = new ActivityPage(page);
    await activity.goto("hosted");
    await expect(page.getByRole("main").getByRole("link", { name: "Tạo kèo" })).toBeVisible();
    await expect(activity.listedMatch("Nháp kèo sáng Chủ nhật")).toContainText("Nháp");
    await activity.listedMatch("Nháp kèo sáng Chủ nhật").getByRole("link", { name: "Nháp kèo sáng Chủ nhật" }).click();
    await page.waitForURL((url) => url.pathname === `/matches/${matchId}/manage`);
  });
});

test.describe("Layout", () => {
  test.use({ viewport: VIEWPORTS.mobile });

  test("TC15 — Boundary: no horizontal scroll at 360px on the Host's screens", async ({ page }) => {
    const { host, venue, match } = await hostedMatch(page, {
      joinMode: "APPROVAL_REQUIRED",
      title: "Giao lưu đánh đôi nam nữ cuối tuần ở Phú Thọ cho người mới chơi và trung bình, đổi cặp liên tục sau mỗi set",
    });
    await joinAs(page, await createPlayer(page, "Nguyễn Hoàng Bảo Khánh Ngọc"), match.id);
    await login(page, host.email, host.password);

    await new OrganizerPage(page).goto();
    await expectNoHorizontalOverflow(page);

    const form = new MatchFormPage(page);
    await form.gotoNew();
    await form.chooseVenue(venue.area, venue.name);
    await expect(form.form()).toBeVisible();
    await expectNoHorizontalOverflow(page);

    const manage = new ManageMatchPage(page);
    await manage.goto(match.id);
    await manage
      .participant("Nguyễn Hoàng Bảo Khánh Ngọc")
      .getByRole("button", { name: "Từ chối Nguyễn Hoàng Bảo Khánh Ngọc", exact: true })
      .click();
    await expectNoHorizontalOverflow(page);
  });

  test("TC16 — Positive: no serious or critical axe violations on the Host's screens", async ({ page }) => {
    const player = await createPlayer(page, "Phan Nhật Minh");
    await login(page, player.email, player.password);
    const organizer = new OrganizerPage(page);
    await organizer.goto();
    expect(await blockingA11yViolations(page)).toEqual([]);

    const { host, venue, match } = await hostedMatch(page, { joinMode: "APPROVAL_REQUIRED" });
    await joinAs(page, player, match.id);
    await page.context().clearCookies();
    await login(page, host.email, host.password);

    const form = new MatchFormPage(page);
    await form.gotoNew();
    expect(await blockingA11yViolations(page)).toEqual([]);
    await form.chooseVenue(venue.area, venue.name);
    await expect(form.form()).toBeVisible();
    expect(await blockingA11yViolations(page)).toEqual([]);

    const manage = new ManageMatchPage(page);
    await manage.goto(match.id);
    await manage.participant("Phan Nhật Minh").getByRole("button", { name: "Từ chối Phan Nhật Minh", exact: true }).click();
    expect(await blockingA11yViolations(page)).toEqual([]);
    await manage.openCancel();
    expect(await blockingA11yViolations(page)).toEqual([]);
  });
});
