/**
 * "Sân đang chơi": the court drawn into the signed-in app, Tách, drawn avatars and play badges (plan F10b, D-26, D-27)
 *
 *   Drawn facts  TC1  Positive — A match's level range is drawn as a six-cell ruler beside the same words, on the card and
 *                               on the match page; the card's slot badge draws one seat per place, the taken ones filled
 *                TC2  Positive — A new player's own profile shows 0 on the flip board with an invitation to the first match,
 *                               and the level's added lines dashed (still self-assessed); the public profile reads
 *                               "0 kèo" without the invitation
 *
 *   Tách         TC3  Positive — An empty "Hoạt động" has Tách waving beside the one next step, hidden from screen readers
 *                TC4  Positive — Joining a match: Tách cheers once the server has confirmed it; opening the match again
 *                               shows the plain outcome
 *                TC5  Positive — A request waiting on the Host shows Tách waiting beside "Đang chờ Host duyệt"
 *                TC6  Negative — A full match ("Kèo đã đủ người") has no Tách
 *
 *   Avatars      TC7  Positive — Choosing "Giày" shows the shoe on the own profile and to anyone on the public profile;
 *                               "Chữ cái đầu" brings the initials back
 *
 *   Badges       TC8  Positive — A new player's profile lists the four badges, none earned, each with its progress
 *                TC9  Positive — Once the Host marks the player present, "Kèo đầu tiên" is earned with its date
 *                TC10 Positive — The public profile shows no badges until the player turns them on, then only the
 *                               earned ones; turning it off hides them again
 *
 *   Layout       TC11 Boundary — No horizontal scroll at 360px: own profile with badges, profile editor, a joined match
 *                TC12 Positive — No serious or critical axe violations on those pages and on an empty "Hoạt động"
 *
 * Needs the API (TRUSTED_PROXY_CIDRS=127.0.0.0/8) with its outbox worker (profile counts are written shortly after
 * attendance), and DATABASE_URL for `cmd/e2e-fixture complete-match`: a presence counts towards a badge only once
 * the match has ended (D-26). Every test makes its own Host, venue (in an area of its own), match and players; matches are free
 * so no payment step gets in the way. Tests that change a setting put it back before they end.
 */
import type { Page } from "@playwright/test";
import { createPlayer } from "./support/accounts";
import { blockingA11yViolations } from "./support/a11y";
import { expectNoHorizontalOverflow, VIEWPORTS } from "./support/layout";
import {
  completeMatch,
  createHost,
  createMatch,
  createVenue,
  joinAs,
  participationOf,
  recordAttendanceAs,
  uniqueArea,
  vietnamTime,
} from "./support/seed";
import { expect, test } from "./support/test";
import { LoginPage } from "./pages/AuthPages";
import { ActivityPage } from "./pages/ActivityPages";
import { MatchDetailPage, MatchesPage } from "./pages/MatchPages";
import { EditProfilePage, PlayerPage, ProfilePage } from "./pages/PlayerPages";

/** A Server Action and the API in one round trip: slow under ten workers (F6). */
const AFTER_ACTION = { timeout: 15_000 };
/** Profile counts are written by the API's outbox after attendance. */
const OUTBOX = { timeout: 30_000 };

async function login(page: Page, email: string, password: string) {
  const login = new LoginPage(page);
  await login.goto();
  await login.login(email, password);
  await page.waitForURL(/\/matches/);
}

/** A Host, a venue in an area of its own, and one free match; `soon` starts it in 20 minutes so attendance is open. */
async function freeMatch(page: Page, input: Parameters<typeof createMatch>[3] = {}, { soon = false } = {}) {
  const host = await createHost(page, "Lê Minh Khang");
  const venue = await createVenue(page, uniqueArea());
  const startAt = soon ? new Date(Date.now() + 20 * 60_000) : vietnamTime(2, 19);
  const match = await createMatch(page, host, venue, { feeMinor: 0, startAt, ...input });
  return { host, venue, match };
}

test.describe("Drawn facts", () => {
  test("TC1 — Positive: the level range is a ruler beside the same words, and the slot badge draws the seats", async ({ page }) => {
    const { venue, match } = await freeMatch(page, { title: "Đôi giao lưu sân Phú Thọ", minLevel: 2, maxLevel: 5, capacity: 8 });
    const player = await createPlayer(page, "Phạm Thu Hà");
    await login(page, player.email, player.password);

    const matches = new MatchesPage(page);
    await matches.goto(`?area=${encodeURIComponent(venue.area)}`);
    await expect(matches.listedMatch(match.title)).toContainText("Mới chơi+ – Khá");
    await expect(matches.rulerFilled(match.title)).toHaveCount(4);
    await expect(matches.listedMatch(match.title)).toContainText("Còn 7/8 chỗ");
    await expect(matches.seats(match.title)).toHaveCount(8);
    await expect(matches.takenSeats(match.title)).toHaveCount(1);

    const detail = new MatchDetailPage(page);
    await detail.goto(match.id);
    await expect(detail.fact("Trình độ")).toHaveText("Mới chơi+ – Khá");
    await expect(detail.levelRulerFilled()).toHaveCount(4);
  });

  test("TC2 — Positive: a new player's own profile invites the first match; the public one just counts", async ({ page }) => {
    const player = await createPlayer(page, "Nguyễn Hoàng Yến");
    await login(page, player.email, player.password);

    const profile = new ProfilePage(page);
    await profile.goto();
    await expect(profile.boardDigits()).toHaveCount(1);
    await expect(profile.boardDigits()).toHaveAttribute("data-digit", "0");
    await expect(profile.fact("Đã chơi")).toContainText("0 kèo");
    await expect(profile.firstMatchInvite()).toBeVisible();
    // A brand-new level has had no post-match feedback: the lines it adds over "Mới chơi" are dashed.
    expect(await profile.dashedLevelLines().count()).toBeGreaterThan(0);
    await expect(profile.fact("Độ tin cậy")).toContainText("Người mới");

    const publicPage = new PlayerPage(page);
    await publicPage.goto(player.accountId);
    expect((await publicPage.fact("Đã chơi").textContent())?.trim()).toBe("0 kèo");
    await expect(page.getByText("Kèo đầu tiên của bạn sẽ được đếm ở đây.")).toHaveCount(0);
  });
});

test.describe("Tách", () => {
  test("TC3 — Positive: an empty Hoạt động has Tách waving beside the next step", async ({ page }) => {
    const player = await createPlayer(page, "Đỗ Thanh Tâm");
    await login(page, player.email, player.password);
    const activity = new ActivityPage(page);
    await activity.goto();
    const mascot = activity.emptyState().locator('[data-mascot="wave"]');
    await expect(mascot).toBeVisible();
    await expect(mascot).toHaveAttribute("aria-hidden", "true");
    await expect(activity.emptyState().getByRole("link", { name: "Tìm kèo" })).toBeVisible();
  });

  test("TC4 — Positive: Tách cheers after a confirmed join, and only then", async ({ page }) => {
    const { match } = await freeMatch(page, { title: "Đánh đôi tối thứ Năm" });
    const player = await createPlayer(page, "Phạm Thu Hà");
    await login(page, player.email, player.password);

    const detail = new MatchDetailPage(page);
    await detail.goto(match.id);
    await expect(detail.mascot()).toHaveCount(0);
    await detail.join();
    await expect(detail.joinPanel()).toContainText("Bạn đã tham gia", AFTER_ACTION);
    await expect(detail.mascot("cheer")).toBeVisible();

    await detail.goto(match.id);
    await expect(detail.joinPanel()).toContainText("Bạn đã tham gia");
    await expect(detail.mascot()).toHaveCount(0);
  });

  test("TC5 — Positive: a request waiting on the Host shows Tách waiting", async ({ page }) => {
    const { match } = await freeMatch(page, { title: "Kèo duyệt tay tối thứ Ba", joinMode: "APPROVAL_REQUIRED" });
    const player = await createPlayer(page, "Trịnh Hải Yến");
    await joinAs(page, player, match.id);
    await login(page, player.email, player.password);

    const detail = new MatchDetailPage(page);
    await detail.goto(match.id);
    await expect(detail.joinPanel()).toContainText("Đang chờ Host duyệt");
    await expect(detail.mascot("wait")).toBeVisible();
  });

  test("TC6 — Negative: a full match has no Tách", async ({ page }) => {
    const { match } = await freeMatch(page, { title: "Kèo đơn đủ người", capacity: 2, format: "SINGLES" });
    await joinAs(page, await createPlayer(page, "Võ Quốc Huy"), match.id);
    const late = await createPlayer(page, "Lý Gia Hân");
    await login(page, late.email, late.password);

    const detail = new MatchDetailPage(page);
    await detail.goto(match.id);
    await expect(detail.joinPanel()).toContainText("Kèo đã đủ người");
    await expect(detail.mascot()).toHaveCount(0);
  });
});

test.describe("Avatars", () => {
  test("TC7 — Positive: a drawn avatar shows on the own and the public profile; initials come back", async ({
    page,
    browser,
  }, testInfo) => {
    const player = await createPlayer(page, "Hồ Ngọc Lan");
    await login(page, player.email, player.password);

    const edit = new EditProfilePage(page);
    await edit.goto();
    await edit.chooseAvatar("Giày");
    await edit.save();
    const profile = new ProfilePage(page);
    await expect(profile.status()).toContainText("Đã lưu hồ sơ", AFTER_ACTION);
    await expect(profile.avatar("preset:shoe")).toBeVisible();

    // Anyone, even a guest, sees the same drawing on the public profile.
    const guest = await browser.newContext({ baseURL: testInfo.project.use.baseURL });
    try {
      const publicPage = new PlayerPage(await guest.newPage());
      await publicPage.goto(player.accountId);
      await expect(publicPage.avatar("preset:shoe")).toBeVisible();
    } finally {
      await guest.close();
    }

    await edit.goto();
    await edit.chooseAvatar("Chữ cái đầu");
    await edit.save();
    await expect(profile.status()).toContainText("Đã lưu hồ sơ", AFTER_ACTION);
    await expect(profile.avatar("preset:shoe")).toHaveCount(0);
  });
});

test.describe("Badges", () => {
  test("TC8 — Positive: a new player sees the four badges, none earned, with progress", async ({ page }) => {
    const player = await createPlayer(page, "Mai Phương Thảo");
    await login(page, player.email, player.password);
    const profile = new ProfilePage(page);
    await profile.goto();
    await expect(profile.badges().getByRole("listitem")).toHaveCount(4);
    for (const [name, progress] of [
      ["Kèo đầu tiên", "0/1"],
      ["Có mặt 10 kèo", "0/10"],
      ["Bạn chơi mới", "0/10"],
      ["Host giữ kèo", "0/5"],
    ]) {
      await expect(profile.badge(name)).toContainText("Chưa có");
      await expect(profile.badge(name)).toContainText(progress);
    }
  });

  test("TC9 — Positive: once marked present, the player has earned Kèo đầu tiên", async ({ page }) => {
    const { host, match } = await freeMatch(page, { title: "Kèo sáng thứ Bảy" }, { soon: true });
    const player = await createPlayer(page, "Vũ Minh Châu");
    await joinAs(page, player, match.id);
    await recordAttendanceAs(page, host, match.id, (await participationOf(page, player, match.id)).id, "CHECKED_IN");
    // A presence counts once the match has ended (D-26); no test can wait for that, so the fixture ends it.
    completeMatch(match.id);

    await login(page, player.email, player.password);
    const profile = new ProfilePage(page);
    await expect
      .poll(async () => {
        await profile.goto();
        return profile.badge("Kèo đầu tiên").textContent();
      }, OUTBOX)
      .toMatch(/Đạt ngày \d{2}\/\d{2}\/\d{4}/);
    await expect(profile.badge("Có mặt 10 kèo")).toContainText("1/10");
  });

  test("TC10 — Positive: badges show on the public profile only when the player turns them on", async ({ page, browser }, testInfo) => {
    const { host, match } = await freeMatch(page, { title: "Kèo chiều Chủ nhật" }, { soon: true });
    const player = await createPlayer(page, "Đặng Quốc Bảo");
    await joinAs(page, player, match.id);
    await recordAttendanceAs(page, host, match.id, (await participationOf(page, player, match.id)).id, "CHECKED_IN");
    // A presence counts once the match has ended (D-26); no test can wait for that, so the fixture ends it.
    completeMatch(match.id);

    const guest = await browser.newContext({ baseURL: testInfo.project.use.baseURL });
    try {
      const publicPage = new PlayerPage(await guest.newPage());
      await publicPage.goto(player.accountId);
      await expect(publicPage.name("Đặng Quốc Bảo")).toBeVisible();
      await expect(publicPage.badges()).toHaveCount(0);

      await login(page, player.email, player.password);
      const edit = new EditProfilePage(page);
      await edit.goto();
      await edit.showBadges(true);
      await edit.save();
      await expect(new ProfilePage(page).status()).toContainText("Đã lưu hồ sơ", AFTER_ACTION);

      await expect
        .poll(async () => {
          await publicPage.goto(player.accountId);
          return publicPage.badge("Kèo đầu tiên").count();
        }, OUTBOX)
        .toBe(1);
      // Only what was earned, never the progress towards the rest.
      await expect(publicPage.badges().getByRole("listitem")).toHaveCount(1);
      await expect(publicPage.badges()).not.toContainText("Chưa có");

      // Self-heal: back to the default.
      await edit.goto();
      await edit.showBadges(false);
      await edit.save();
      await expect(new ProfilePage(page).status()).toContainText("Đã lưu hồ sơ", AFTER_ACTION);
      await publicPage.goto(player.accountId);
      await expect(publicPage.badges()).toHaveCount(0);
    } finally {
      await guest.close();
    }
  });
});

test.describe("Layout", () => {
  test("TC11 — Boundary: no horizontal scroll at 360px on the profile, the editor and a joined match", async ({ page }) => {
    const { match } = await freeMatch(page, { title: "Kèo giao lưu có tên rất dài để thử xuống dòng trên điện thoại nhỏ" });
    const player = await createPlayer(page, "Nguyễn Thị Phương Thảo Nguyên");
    await page.setViewportSize(VIEWPORTS.mobile);
    await login(page, player.email, player.password);

    const detail = new MatchDetailPage(page);
    await detail.goto(match.id);
    await detail.join();
    await expect(detail.mascot("cheer")).toBeVisible(AFTER_ACTION);
    await expectNoHorizontalOverflow(page);

    await new ProfilePage(page).goto();
    await expect(new ProfilePage(page).badges()).toBeVisible();
    await expectNoHorizontalOverflow(page);

    await new EditProfilePage(page).goto();
    await expectNoHorizontalOverflow(page);
  });

  test("TC12 — Positive: no serious or critical axe violations", async ({ page }) => {
    const player = await createPlayer(page, "Lâm Bảo Ngọc");
    await login(page, player.email, player.password);
    for (const path of ["/profile", "/profile/edit", `/players/${player.accountId}`, "/activity"]) {
      await page.goto(path);
      expect(await blockingA11yViolations(page), path).toEqual([]);
    }
  });
});
