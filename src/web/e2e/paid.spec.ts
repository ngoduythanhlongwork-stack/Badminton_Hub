/**
 * Paid matches: manual transfer, the Host's confirmation, refunds (plan F8)
 *
 *   Paying      TC1  Positive — Joining a match with a deposit holds the place: the fee and deposit first, then "Đang giữ chỗ"
 *                              with its end time, and the payment page shows the amount, where to send it and how
 *               TC2  Positive — Reporting the transfer: "Chờ Host xác nhận", and the hold runs longer (the server's new time)
 *               TC3  Boundary — Double-clicking "Báo đã chuyển" records exactly one report
 *               TC4  Negative — A report without a transaction reference is refused before it is sent
 *               TC5  Positive — A fee without a deposit: the player is in at once, pays before the start, and the Host sees the report
 *
 *   Confirming  TC6  Positive — The Host confirms the deposit in "Quản lý kèo": the player is in, the report reads as received
 *               TC7  Positive — On /payments the Host confirms a smaller amount: the player sees what was received and what is left
 *               TC8  Negative — The Host marks "Không thấy tiền": the player reads the reason and the next step, and can report again
 *
 *   Refunds     TC9  Positive — The Host cancels a match a player paid for: the Host is told what to send back and to whom,
 *                              reports it sent, and the player confirms it arrived
 *               TC10 Negative — The player reports a refund that did not arrive: both sides read "báo chưa nhận được" with the reason
 *
 *   Authoring   TC11 Positive — The Host drafts a paid match through the form: fee, deposit and payment details reach the review
 *               TC12 Negative — A deposit above the fee, or a fee without payment details, is refused and saves nothing
 *
 *   Layout      TC13 Boundary — No horizontal scroll at 360px: the payment page, /payments with a confirmation, /refunds
 *               TC14 Positive — No serious or critical axe violations on those pages
 *
 * Needs the API (TRUSTED_PROXY_CIDRS=127.0.0.0/8) with its outbox worker: obligations, the longer hold and refunds
 * are written shortly after the request that causes them, so the assertions that depend on them wait. Every test
 * makes its own Host, venue (in an area of its own), match and players. Expiring a hold takes 30 minutes and is
 * covered by unit tests of the countdown, not here.
 */
import type { Browser, Page, TestInfo } from "@playwright/test";
import { createPlayer } from "./support/accounts";
import { blockingA11yViolations } from "./support/a11y";
import { expectNoHorizontalOverflow, VIEWPORTS } from "./support/layout";
import {
  acknowledgeAs,
  cancelMatch,
  createHost,
  createMatch,
  createVenue,
  joinAs,
  participationOf,
  reportTransferAs,
  transferReportsOf,
  uniqueArea,
  vietnamTime,
  type Host,
} from "./support/seed";
import { expect, test } from "./support/test";
import { LoginPage } from "./pages/AuthPages";
import { MatchDetailPage } from "./pages/MatchPages";
import { DEFAULT_DETAILS, ManageMatchPage, MatchFormPage } from "./pages/HostPages";
import { PaymentPage, PaymentsPage, RefundsPage } from "./pages/PaymentPages";

/** A Server Action, the API and sometimes its outbox in one round trip: slow under ten workers (F6). */
const AFTER_ACTION = { timeout: 15_000 };
/** The amounts appear once the API's outbox has run (slower on CI); the page re-reads for 30 seconds meanwhile. */
const AMOUNTS_WRITTEN = { timeout: 30_000 };

async function login(page: Page, email: string, password: string, next?: string) {
  const login = new LoginPage(page);
  await login.goto(next);
  await login.login(email, password);
  await page.waitForURL(next ? (url) => url.pathname === next : /\/matches/);
}

/** A second person in the same test, in a browser context of their own. */
async function signedIn(browser: Browser, testInfo: TestInfo, account: { email: string; password: string }) {
  const context = await browser.newContext({ baseURL: testInfo.project.use.baseURL });
  const page = await context.newPage();
  await login(page, account.email, account.password);
  return { page, close: () => context.close() };
}

/** "19:42": a time as the venue (Vietnam) shows it. */
function vietnamClock(iso: string): string {
  return new Intl.DateTimeFormat("vi-VN", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Asia/Ho_Chi_Minh" }).format(
    new Date(iso),
  );
}

/** A Host and a published paid match: 80.000 ₫ a player, 30.000 ₫ of it as the deposit unless told otherwise. */
async function paidMatch(page: Page, input: Parameters<typeof createMatch>[3] = {}) {
  const host = await createHost(page, "Lê Minh Khang");
  const venue = await createVenue(page, uniqueArea());
  const match = await createMatch(page, host, venue, { feeMinor: 80000, depositMinor: 30000, title: "Kèo có phí tối thứ Bảy", ...input });
  return { host, venue, match };
}

/** A player who joined the match through the API; their place waits on the deposit. */
async function joinedPlayer(page: Page, matchId: string, name = "Vũ Minh Châu") {
  const player = await createPlayer(page, name);
  await joinAs(page, player, matchId);
  const participation = await participationOf(page, player, matchId);
  return { player, participation };
}

test.describe("Paying", () => {
  test("TC1 — Positive: joining a match with a deposit holds the place and shows where to send the money", async ({ page }) => {
    const { match } = await paidMatch(page);
    const player = await createPlayer(page, "Hồ Thanh Tâm");
    await login(page, player.email, player.password);

    const detail = new MatchDetailPage(page);
    await detail.goto(match.id);
    await expect(detail.joinPanel()).toContainText("80.000");
    await expect(detail.joinPanel()).toContainText("Đặt cọc 30.000");
    await detail.join();
    // "Đang giữ chỗ…" is also the button's label while the join is out: wait for the outcome, which names the deadline.
    await expect(detail.joinPanel()).toContainText("Đang giữ chỗ đến", AFTER_ACTION);

    const participation = await participationOf(page, player, match.id);
    expect(participation.status).toBe("AWAITING_PAYMENT");
    await expect(detail.joinPanel()).toContainText(vietnamClock(participation.hold!.expiresAt));

    await detail.joinPanel().getByRole("link", { name: "Chuyển khoản" }).click();
    await page.waitForURL((url) => url.pathname === `/participations/${participation.id}/payment`);
    const payment = new PaymentPage(page);
    await expect(payment.heading()).toHaveText("Chuyển khoản");
    await expect(payment.hold()).toContainText(vietnamClock(participation.hold!.expiresAt));
    await expect(payment.obligation("Tiền cọc")).toContainText("30.000", AFTER_ACTION);
    await expect(payment.obligation("Tiền phí")).toContainText("50.000");
    await expect(payment.recipient()).toContainText("Ngân hàng Demo");
    await expect(payment.recipient()).toContainText("Nội dung chuyển khoản");
  });

  test("TC2 — Positive: reporting the transfer waits on the Host and keeps the place longer", async ({ page }) => {
    const { match } = await paidMatch(page);
    const { player, participation } = await joinedPlayer(page, match.id);
    await login(page, player.email, player.password);

    const payment = new PaymentPage(page);
    await payment.goto(participation.id, match.id);
    await expect(payment.obligation("Tiền cọc")).toContainText("Chưa chuyển", AMOUNTS_WRITTEN);
    await payment.reportTransfer("Tiền cọc", "FT2612081905");
    await expect(payment.report("Tiền cọc", "FT2612081905")).toContainText("Chờ Host xác nhận", AFTER_ACTION);

    // The longer hold is written by the API's outbox a moment later; the page shows the server's time, never its own guess.
    await expect
      .poll(async () => (await participationOf(page, player, match.id)).hold!.expiresAt, AFTER_ACTION)
      .not.toBe(participation.hold!.expiresAt);
    const extended = (await participationOf(page, player, match.id)).hold!;
    await page.reload();
    await expect(payment.hold()).toContainText(vietnamClock(extended.expiresAt));
    await expect(payment.hold()).toContainText("chờ Host xác nhận");
  });

  test("TC3 — Boundary: double-clicking Báo đã chuyển records one report", async ({ page }) => {
    const { match, host } = await paidMatch(page);
    const { player, participation } = await joinedPlayer(page, match.id);
    await login(page, player.email, player.password);

    const payment = new PaymentPage(page);
    await payment.goto(participation.id, match.id);
    await expect(payment.obligation("Tiền cọc")).toContainText("Chưa chuyển", AMOUNTS_WRITTEN);
    const form = payment.obligation("Tiền cọc");
    await form.getByRole("textbox", { name: "Mã giao dịch" }).fill("FT-DOUBLE-1");
    await payment.submitButton("Tiền cọc").dblclick();
    await expect(payment.report("Tiền cọc", "FT-DOUBLE-1")).toBeVisible(AFTER_ACTION);
    await expect.poll(async () => (await transferReportsOf(page, host, participation.id)).length, AFTER_ACTION).toBe(1);
  });

  test("TC4 — Negative: a report without a transaction reference is refused before it is sent", async ({ page }) => {
    const { match, host } = await paidMatch(page);
    const { player, participation } = await joinedPlayer(page, match.id);
    await login(page, player.email, player.password);

    const payment = new PaymentPage(page);
    await payment.goto(participation.id, match.id);
    await expect(payment.obligation("Tiền cọc")).toContainText("Chưa chuyển", AMOUNTS_WRITTEN);
    await payment.submitButton("Tiền cọc").click();
    const reference = payment.obligation("Tiền cọc").getByRole("textbox", { name: "Mã giao dịch" });
    await expect(reference).toHaveAttribute("aria-invalid", "true");
    await expect(reference).toBeFocused();
    expect(await transferReportsOf(page, host, participation.id)).toHaveLength(0);
  });

  test("TC5 — Positive: a fee without a deposit lets the player in at once; the transfer still reaches the Host", async ({
    page,
    browser,
  }, testInfo) => {
    const { host, match } = await paidMatch(page, { depositMinor: 0, title: "Kèo trả phí trước giờ chơi" });
    const player = await createPlayer(page, "Đặng Gia Huy");
    await login(page, player.email, player.password);

    const detail = new MatchDetailPage(page);
    await detail.goto(match.id);
    await detail.join();
    await expect(detail.joinPanel()).toContainText("Bạn đã tham gia", AFTER_ACTION);
    await expect(detail.joinPanel()).toContainText("80.000");
    await detail.joinPanel().getByRole("link", { name: "Chuyển khoản" }).click();

    const payment = new PaymentPage(page);
    await expect(payment.hold()).toHaveCount(0);
    await expect(payment.obligation("Tiền phí")).toContainText("trước giờ chơi", AFTER_ACTION);
    await payment.reportTransfer("Tiền phí", "FT-FEE-ONLY");
    await expect(payment.report("Tiền phí", "FT-FEE-ONLY")).toContainText("Chờ Host xác nhận", AFTER_ACTION);

    const other = await signedIn(browser, testInfo, host);
    try {
      const manage = new ManageMatchPage(other.page);
      await manage.goto(match.id);
      await expect(manage.payment("Đặng Gia Huy")).toContainText("Đã báo chuyển 80.000");
    } finally {
      await other.close();
    }
  });
});

test.describe("Confirming", () => {
  test("TC6 — Positive: the Host confirms the deposit in Quản lý kèo and the player is in", async ({ page, browser }, testInfo) => {
    const { host, match } = await paidMatch(page);
    const { player, participation } = await joinedPlayer(page, match.id, "Nguyễn Hải Yến");
    await reportTransferAs(page, player, participation.id, "FT-ACK-1");
    await login(page, host.email, host.password);

    const manage = new ManageMatchPage(page);
    await manage.goto(match.id);
    await expect(manage.payment("Nguyễn Hải Yến")).toContainText("Đã báo chuyển 30.000");
    await manage.confirmation("Nguyễn Hải Yến").receivedAll();
    await expect(manage.notice()).toContainText("Nguyễn Hải Yến", AFTER_ACTION);
    await expect(manage.payment("Nguyễn Hải Yến")).toContainText("Đã nhận 30.000");
    await expect.poll(async () => (await participationOf(page, player, match.id)).status, AFTER_ACTION).toBe("JOINED");

    const theirs = await signedIn(browser, testInfo, player);
    try {
      const detail = new MatchDetailPage(theirs.page);
      await detail.goto(match.id);
      await expect(detail.joinPanel()).toContainText("Bạn đã tham gia");
      await expect(detail.joinPanel()).toContainText("50.000");
      const payment = new PaymentPage(theirs.page);
      await payment.goto(participation.id);
      await expect(payment.report("Tiền cọc", "FT-ACK-1")).toContainText("Host đã nhận 30.000");
    } finally {
      await theirs.close();
    }
  });

  test("TC7 — Positive: on /payments the Host confirms a smaller amount and the player sees what is left", async ({
    page,
    browser,
  }, testInfo) => {
    const { host, match } = await paidMatch(page);
    const { player, participation } = await joinedPlayer(page, match.id, "Trịnh Bảo Ngọc");
    await reportTransferAs(page, player, participation.id, "FT-PART-1");
    await login(page, host.email, host.password);

    const payments = new PaymentsPage(page);
    await payments.goto();
    await expect(payments.pending("Trịnh Bảo Ngọc")).toContainText("Kèo có phí tối thứ Bảy");
    await expect(payments.pending("Trịnh Bảo Ngọc")).toContainText("FT-PART-1");
    await payments.confirmation("Trịnh Bảo Ngọc").receivedOther(20000);
    await expect(payments.notice()).toContainText("20.000", AFTER_ACTION);
    await expect(payments.pending("Trịnh Bảo Ngọc")).toHaveCount(0);

    const theirs = await signedIn(browser, testInfo, player);
    try {
      const payment = new PaymentPage(theirs.page);
      await payment.goto(participation.id);
      await expect(payment.report("Tiền cọc", "FT-PART-1")).toContainText("Host đã nhận 20.000");
      await expect(payment.obligation("Tiền cọc")).toContainText("còn 10.000");
    } finally {
      await theirs.close();
    }
  });

  test("TC8 — Negative: the Host does not see the money; the player reads why and reports again", async ({ page, browser }, testInfo) => {
    const { host, match } = await paidMatch(page);
    const { player, participation } = await joinedPlayer(page, match.id, "Lý Gia Bảo");
    await reportTransferAs(page, player, participation.id, "FT-MISSING");
    await login(page, host.email, host.password);

    const payments = new PaymentsPage(page);
    await payments.goto();
    await payments.confirmation("Lý Gia Bảo").notFound("Lý do khác", "Chưa thấy khoản nào mang mã FT-MISSING.");
    await expect(payments.notice()).toContainText("Lý Gia Bảo", AFTER_ACTION);

    const theirs = await signedIn(browser, testInfo, player);
    try {
      const payment = new PaymentPage(theirs.page);
      await payment.goto(participation.id);
      const report = payment.report("Tiền cọc", "FT-MISSING");
      await expect(report).toContainText("Host chưa thấy khoản này");
      await expect(report).toContainText("Chưa thấy khoản nào mang mã FT-MISSING.");
      await expect(payment.obligation("Tiền cọc")).toContainText("báo lại");
      await payment.reportTransfer("Tiền cọc", "FT-MISSING-2");
      await expect(payment.report("Tiền cọc", "FT-MISSING-2")).toContainText("Chờ Host xác nhận", AFTER_ACTION);
    } finally {
      await theirs.close();
    }
  });
});

test.describe("Refunds", () => {
  /** A player whose 30.000 ₫ deposit the Host received, then the Host cancelled the match. */
  async function refundOwed(page: Page, playerName: string) {
    const { host, match } = await paidMatch(page, { title: `Kèo bị hủy của ${playerName}` });
    const { player, participation } = await joinedPlayer(page, match.id, playerName);
    const report = await reportTransferAs(page, player, participation.id, `FT-REFUND-${participation.id.slice(0, 6)}`);
    await acknowledgeAs(page, host, report.id, 30000);
    await expect.poll(async () => (await participationOf(page, player, match.id)).status, AFTER_ACTION).toBe("JOINED");
    await cancelMatch(page, host, match.id);
    return { host, match, player };
  }

  /** Refunds are written by the outbox after the cancellation: reload until it shows. */
  async function waitForRow(page: Page, row: () => ReturnType<RefundsPage["outgoing"]>) {
    await expect(async () => {
      await page.reload();
      await expect(row()).toBeVisible({ timeout: 1_000 });
    }).toPass(AFTER_ACTION);
  }

  test("TC9 — Positive: the Host sends a cancelled match's deposit back and the player confirms it", async ({
    page,
    browser,
  }, testInfo) => {
    const { host, match, player } = await refundOwed(page, "Phan Quốc Việt");
    await login(page, host.email, host.password);

    const refunds = new RefundsPage(page);
    await refunds.goto();
    await waitForRow(page, () => refunds.outgoing("Phan Quốc Việt"));
    await expect(refunds.outgoing("Phan Quốc Việt")).toContainText("30.000");
    await expect(refunds.outgoing("Phan Quốc Việt")).toContainText(match.title);
    await refunds.reportSent("Phan Quốc Việt", "FT-HOAN-1");
    await expect(refunds.outgoing("Phan Quốc Việt")).toContainText("Chờ người chơi xác nhận", AFTER_ACTION);

    const theirs = await signedIn(browser, testInfo, player);
    try {
      const mine = new RefundsPage(theirs.page);
      await mine.goto();
      await expect(mine.incoming(match.title)).toContainText("FT-HOAN-1");
      await mine.confirmReceived(match.title);
      await expect(mine.incoming(match.title)).toContainText("Đã nhận lại tiền", AFTER_ACTION);
    } finally {
      await theirs.close();
    }
  });

  test("TC10 — Negative: the player reports a refund that did not arrive", async ({ page, browser }, testInfo) => {
    const { host, match, player } = await refundOwed(page, "Đoàn Thu Trang");
    await login(page, host.email, host.password);
    const refunds = new RefundsPage(page);
    await refunds.goto();
    await waitForRow(page, () => refunds.outgoing("Đoàn Thu Trang"));
    await refunds.reportSent("Đoàn Thu Trang", "FT-HOAN-2");
    await expect(refunds.outgoing("Đoàn Thu Trang")).toContainText("Chờ người chơi xác nhận", AFTER_ACTION);

    const theirs = await signedIn(browser, testInfo, player);
    try {
      const mine = new RefundsPage(theirs.page);
      await mine.goto();
      await mine.dispute(match.title, "Chưa thấy tiền vào tài khoản");
      await expect(mine.incoming(match.title)).toContainText("Bạn đã báo chưa nhận được: Chưa thấy tiền vào tài khoản", AFTER_ACTION);
    } finally {
      await theirs.close();
    }
    await page.reload();
    await expect(refunds.outgoing("Đoàn Thu Trang")).toContainText("Đoàn Thu Trang báo chưa nhận được: Chưa thấy tiền vào tài khoản");
  });
});

test.describe("Authoring", () => {
  /** "2026-12-10": the date in Vietnam `days` from today, as a date input takes it. */
  function vietnamDate(days: number): string {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(vietnamTime(days, 12));
  }

  test("TC11 — Positive: a paid match drafted through the form shows its fee, deposit and payment details", async ({ page }) => {
    const host = await createHost(page, "Lê Minh Khang");
    const venue = await createVenue(page, uniqueArea());
    await login(page, host.email, host.password);

    const form = new MatchFormPage(page);
    await form.gotoNew();
    await form.chooseVenue(venue.area, venue.name);
    await form.fill({
      ...DEFAULT_DETAILS,
      title: "Kèo có phí qua form",
      date: vietnamDate(3),
      fee: 90000,
      deposit: 40000,
      recipient: "Ngân hàng Demo · 0000 3333 4444 · LE MINH KHANG",
      instructions: "Ghi tên bạn khi chuyển.",
    });
    await form.saveDraft();
    await page.waitForURL(/\/manage(\?|$)/, AFTER_ACTION);
    const review = page.getByRole("region", { name: "Người chơi sẽ thấy" });
    await expect(review).toContainText("90.000");
    await expect(review).toContainText("40.000");
    await expect(review).toContainText("0000 3333 4444");
  });

  test("TC12 — Negative: a deposit above the fee, or a fee without payment details, saves nothing", async ({ page }) => {
    const host = await createHost(page, "Lê Minh Khang");
    const venue = await createVenue(page, uniqueArea());
    await login(page, host.email, host.password);

    const form = new MatchFormPage(page);
    await form.gotoNew();
    await form.chooseVenue(venue.area, venue.name);
    await form.fill({ ...DEFAULT_DETAILS, date: vietnamDate(3), fee: 50000, deposit: 60000, recipient: "", instructions: "" });
    await form.saveDraft();
    await expect(form.field("spinbutton", "Tiền cọc khi tham gia")).toHaveAttribute("aria-invalid", "true");
    await expect(form.field("textbox", "Tài khoản nhận tiền")).toHaveAttribute("aria-invalid", "true");
    await expect(page).toHaveURL(/\/matches\/new/);
  });
});

test.describe("Layout", () => {
  test.use({ viewport: VIEWPORTS.mobile });

  async function seeded(page: Page) {
    const { host, match } = await paidMatch(page, {
      title: "Giao lưu cầu lông có phí ở Phú Thọ cho người mới chơi và trung bình, đổi cặp liên tục",
    });
    const { player, participation } = await joinedPlayer(page, match.id, "Nguyễn Hoàng Bảo Khánh Ngọc");
    await reportTransferAs(page, player, participation.id, "FT2612081905ABCDEF");
    return { host, match, player, participation };
  }

  test("TC13 — Boundary: no horizontal scroll at 360px on the payment screens", async ({ page, browser }, testInfo) => {
    const { host, player, participation } = await seeded(page);
    await login(page, player.email, player.password);
    const payment = new PaymentPage(page);
    await payment.goto(participation.id);
    await expect(payment.report("Tiền cọc", "FT2612081905ABCDEF")).toBeVisible(AFTER_ACTION);
    await expectNoHorizontalOverflow(page);
    await new RefundsPage(page).goto();
    await expectNoHorizontalOverflow(page);

    const other = await signedIn(browser, testInfo, host as Host);
    try {
      await other.page.setViewportSize(VIEWPORTS.mobile);
      const payments = new PaymentsPage(other.page);
      await payments.goto();
      await other.page
        .getByRole("button", { name: /^Đã nhận tiền/ })
        .first()
        .click();
      await expectNoHorizontalOverflow(other.page);
    } finally {
      await other.close();
    }
  });

  test("TC14 — Positive: no serious or critical axe violations on the payment screens", async ({ page, browser }, testInfo) => {
    const { host, player, participation } = await seeded(page);
    await login(page, player.email, player.password);
    const payment = new PaymentPage(page);
    await payment.goto(participation.id);
    await expect(payment.report("Tiền cọc", "FT2612081905ABCDEF")).toBeVisible(AFTER_ACTION);
    expect(await blockingA11yViolations(page)).toEqual([]);
    await new RefundsPage(page).goto();
    expect(await blockingA11yViolations(page)).toEqual([]);

    const other = await signedIn(browser, testInfo, host as Host);
    try {
      const payments = new PaymentsPage(other.page);
      await payments.goto();
      await other.page.getByRole("button", { name: /^Không thấy tiền/ }).click();
      expect(await blockingA11yViolations(other.page)).toEqual([]);
    } finally {
      await other.close();
    }
  });
});
