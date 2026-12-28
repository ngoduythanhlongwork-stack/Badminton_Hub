/**
 * Onboarding, profile and settings (plan F4)
 *
 *   Onboarding  TC1  Positive — A new player completes the four steps and lands on /matches with a confirmation
 *               TC2  Positive — Reloading mid-way keeps the answers and resumes at the first unanswered step (PL-AC02)
 *               TC3  Negative — A date of birth under 18 is refused on the client with the reason, nothing is sent (PL-AC01)
 *               TC4  Negative — Continuing with nothing chosen names each missing answer
 *               TC5  Positive — A player with a finished profile logs in to /matches, not onboarding
 *
 *   Profile     TC6  Positive — Own public page shows the level just declared, nothing private (D-09)
 *               TC7  Positive — Editing level and area after onboarding saves; the date of birth stays fixed (D-10)
 *               TC8  Negative — An unknown or malformed player id shows "Không tìm thấy người chơi"
 *
 *   Settings    TC9  Positive — Turning email reminders off survives a reload (then turned back on)
 *               TC10 Positive — A blocked player is listed and can be unblocked
 *
 *   Layout      TC11 Boundary — No horizontal scroll at 360px on every F4 page, with a long Vietnamese name
 *               TC12 Positive — No serious or critical axe violations on every F4 page
 *
 * Needs the API on E2E_API_URL with TRUSTED_PROXY_CIDRS=127.0.0.0/8 and email to Mailpit. Every
 * test makes its own accounts, so the suite re-runs cleanly; TC9 restores the setting it changed.
 */
import { apiBlock, createPlayer, createVerifiedAccount, PROFILE } from "./support/accounts";
import { blockingA11yViolations } from "./support/a11y";
import { expectNoHorizontalOverflow, VIEWPORTS } from "./support/layout";
import { expect, test } from "./support/test";
import { AppFrame, LoginPage } from "./pages/AuthPages";
import { EditProfilePage, OnboardingPage, PlayerPage, ProfilePage, SettingsPage } from "./pages/PlayerPages";
import type { Page } from "@playwright/test";

async function signIn(page: Page, email: string, password: string, next?: string): Promise<void> {
  const login = new LoginPage(page);
  await login.goto(next);
  await login.login(email, password);
}

const ABOUT = { name: "Lê Hoàng Phúc", day: "15", month: "8", year: "1995", gender: "Nam" };
const LEVEL = { experience: "1–3 năm", level: "Trung bình+" };
const PLAY = { formats: ["Đánh đôi"], styles: ["Giao lưu"], periods: ["Buổi tối"], area: "Quận 10" };

test.describe("Onboarding", () => {
  test("TC1 — Positive: a new player completes the four steps and lands on /matches", async ({ page }) => {
    const { email, password } = await createVerifiedAccount(page);
    await signIn(page, email, password);
    await expect(page).toHaveURL(/\/onboarding$/);

    const onboarding = new OnboardingPage(page);
    await expect(onboarding.stepHeading("Về bạn")).toBeVisible();
    await onboarding.fillAbout(ABOUT);
    await onboarding.continue();
    await expect(onboarding.stepHeading("Trình độ")).toBeVisible();
    await onboarding.fillLevel(LEVEL);
    await onboarding.continue();
    await expect(onboarding.stepHeading("Cách bạn chơi")).toBeVisible();
    await onboarding.fillPlay(PLAY);
    await onboarding.continue();
    await expect(onboarding.stepHeading("Xem lại")).toBeVisible();
    await expect(page.getByRole("main")).toContainText("15/08/1995");
    await onboarding.complete();

    await expect(page).toHaveURL(/\/matches\?onboarded=1$/);
    await expect(page.getByRole("main").getByRole("status")).toContainText("Hồ sơ đã hoàn tất");
    await expect(new AppFrame(page).account(ABOUT.name)).toBeVisible();
  });

  test("TC2 — Positive: reloading mid-way keeps the answers and resumes where the player stopped", async ({ page }) => {
    const { email, password } = await createVerifiedAccount(page);
    await signIn(page, email, password);
    const onboarding = new OnboardingPage(page);
    await onboarding.fillAbout(ABOUT);
    await onboarding.continue();
    await expect(onboarding.stepHeading("Trình độ")).toBeVisible();

    // Leave and come back: the draft was saved, so onboarding resumes at step 2.
    await page.goto("/matches");
    await onboarding.goto();
    await expect(onboarding.stepHeading("Trình độ")).toBeVisible();
    await page.getByRole("link", { name: "Quay lại" }).click();
    await expect(onboarding.stepHeading("Về bạn")).toBeVisible();
    await expect(onboarding.displayName()).toHaveValue(ABOUT.name);
    await page.reload();
    await expect(page.getByLabel("Năm", { exact: true })).toHaveValue("1995");
  });

  test("TC3 — Negative: a date of birth under 18 is refused before anything is sent", async ({ page }) => {
    const { email, password } = await createVerifiedAccount(page);
    await signIn(page, email, password);
    const onboarding = new OnboardingPage(page);
    const nextYear = new Date().getFullYear() - 17;
    const posts: string[] = [];
    page.on("request", (request) => {
      if (request.method() === "POST") posts.push(request.url());
    });
    await onboarding.fillAbout({ ...ABOUT, year: String(nextYear) });
    await onboarding.continue();
    await expect(onboarding.fieldError("Badminton Hub hiện chỉ dành cho người từ 18 tuổi trở lên.")).toBeVisible();
    await expect(page.getByLabel("Ngày", { exact: true })).toBeFocused();
    expect(posts).toEqual([]);
  });

  test("TC4 — Negative: continuing with nothing chosen names each missing answer", async ({ page }) => {
    const { email, password } = await createVerifiedAccount(page);
    await signIn(page, email, password);
    const onboarding = new OnboardingPage(page);
    await onboarding.fillAbout(ABOUT);
    await onboarding.continue();
    await onboarding.continue();
    await expect(onboarding.fieldError("Chọn thời gian bạn đã chơi cầu lông.")).toBeVisible();
    await expect(onboarding.fieldError("Chọn trình độ gần nhất với bạn.")).toBeVisible();
    await expect(page.getByRole("radio", { name: "Dưới 3 tháng", exact: true })).toBeFocused();
  });

  test("TC5 — Positive: a player with a finished profile logs in to /matches", async ({ page }) => {
    const { email, password } = await createPlayer(page);
    await signIn(page, email, password);
    await expect(page).toHaveURL(/\/matches$/);
    await expect(page.getByRole("main").getByText("Bạn chưa có hồ sơ người chơi")).toHaveCount(0);
  });
});

test.describe("Profile", () => {
  test("TC6 — Positive: own public page shows the declared level and nothing private", async ({ page }) => {
    const { email, password, displayName } = await createPlayer(page);
    await signIn(page, email, password, "/profile");
    const profile = new ProfilePage(page);
    await expect(profile.name(displayName)).toBeVisible();
    await profile.openPublicProfile();

    const player = new PlayerPage(page);
    await expect(player.name(displayName)).toBeVisible();
    await expect(player.fact("Trình độ")).toContainText("Trung bình");
    await expect(player.fact("Độ tin cậy")).toContainText("Người mới");
    const main = page.getByRole("main");
    await expect(main).not.toContainText(email);
    await expect(main).not.toContainText("1994");
    await expect(main).not.toContainText(PROFILE.regularArea);
  });

  test("TC7 — Positive: editing after onboarding saves; the date of birth stays fixed", async ({ page }) => {
    const { email, password } = await createPlayer(page);
    await signIn(page, email, password, "/profile");
    const profile = new ProfilePage(page);
    await profile.edit();
    const edit = new EditProfilePage(page);
    await expect(edit.dateOfBirthIsFixed()).toBeVisible();
    await expect(page.getByLabel("Năm", { exact: true })).toHaveCount(0);
    await edit.chooseLevel("Khá");
    await edit.setArea("Bình Thạnh");
    await edit.save();

    await expect(page).toHaveURL(/\/profile\?saved=1$/);
    await expect(profile.status()).toContainText("Đã lưu hồ sơ.");
    await expect(profile.detail("Khu vực")).toHaveText("Bình Thạnh");
    await expect(page.getByRole("main")).toContainText("Khá");
    await expect(profile.detail("Ngày sinh")).toHaveText("21/03/1994");
  });

  test("TC8 — Negative: an unknown or malformed player id shows not found", async ({ page }) => {
    const player = new PlayerPage(page);
    await player.goto("00000000-0000-4000-8000-000000000000");
    await expect(player.notFound()).toBeVisible();
    await player.goto("khong-phai-id");
    await expect(player.notFound()).toBeVisible();
  });
});

test.describe("Settings", () => {
  test("TC9 — Positive: turning email reminders off survives a reload", async ({ page }) => {
    const { email, password } = await createPlayer(page);
    await signIn(page, email, password, "/settings");
    const settings = new SettingsPage(page);
    await expect(settings.emailReminders()).toHaveAttribute("aria-checked", "true");
    await settings.emailReminders().click();
    await expect(settings.status()).toContainText("Đã tắt nhắc lịch qua email.");
    await page.reload();
    await expect(settings.emailReminders()).toHaveAttribute("aria-checked", "false");

    // Self-heal: back to the default.
    await settings.emailReminders().click();
    await expect(settings.status()).toContainText("Đã bật nhắc lịch qua email.");
    await expect(settings.emailReminders()).toHaveAttribute("aria-checked", "true");
  });

  test("TC10 — Positive: a blocked player is listed and can be unblocked", async ({ page }) => {
    const other = await createPlayer(page, "Phạm Quốc Bảo");
    const me = await createPlayer(page);
    await apiBlock(page, me.accessToken, other.accountId);
    await signIn(page, me.email, me.password, "/settings");
    const settings = new SettingsPage(page);
    await expect(settings.blocked(other.displayName)).toBeVisible();
    await settings.unblock(other.displayName);
    await expect(page).toHaveURL(/\/settings\?unblocked=1$/);
    await expect(settings.status()).toContainText("Đã bỏ chặn.");
    await expect(settings.noOneBlocked()).toBeVisible();
  });
});

const LONG_NAME = "Nguyễn Hoàng Thị Thanh Hương Ngọc Diễm Phượng Khánh Linh Bảo Trâm Quỳnh Như Ý";

test.describe("F4 pages — mobile 360px", () => {
  test.use({ viewport: VIEWPORTS.mobile });

  test("TC11 — Boundary: no horizontal scroll on every F4 page with a long Vietnamese name", async ({ page }) => {
    const { email, password, accountId } = await createPlayer(page, LONG_NAME);
    await signIn(page, email, password, "/profile");
    for (const path of ["/profile", "/profile/edit", "/settings", `/players/${accountId}`]) {
      await page.goto(path);
      await expectNoHorizontalOverflow(page);
    }
    const fresh = await createVerifiedAccount(page);
    await page.context().clearCookies();
    await signIn(page, fresh.email, fresh.password);
    await expect(page).toHaveURL(/\/onboarding$/);
    await expectNoHorizontalOverflow(page);
  });

  test("TC12 — Positive: no serious or critical axe violations on every F4 page", async ({ page }) => {
    const { email, password, accountId } = await createPlayer(page);
    await signIn(page, email, password, "/profile");
    for (const path of ["/profile", "/profile/edit", "/settings", `/players/${accountId}`, "/players/khong-phai-id"]) {
      await page.goto(path);
      expect(await blockingA11yViolations(page), path).toEqual([]);
    }
    const fresh = await createVerifiedAccount(page);
    await page.context().clearCookies();
    await signIn(page, fresh.email, fresh.password);
    const onboarding = new OnboardingPage(page);
    await expect(onboarding.stepHeading("Về bạn")).toBeVisible();
    // The step is in the page title, and the title arrives after the step itself: checked too soon, the page has
    // none for a moment, which axe reports as a missing title.
    await expect(page).toHaveTitle(/^Bước 1: /);
    expect(await blockingA11yViolations(page), "/onboarding step 1").toEqual([]);
    await onboarding.fillAbout(ABOUT);
    await onboarding.continue();
    await expect(onboarding.stepHeading("Trình độ")).toBeVisible();
    await expect(page).toHaveTitle(/^Bước 2: /);
    expect(await blockingA11yViolations(page), "/onboarding step 2").toEqual([]);
    await onboarding.fillLevel(LEVEL);
    await onboarding.continue();
    await expect(onboarding.stepHeading("Cách bạn chơi")).toBeVisible();
    await expect(page).toHaveTitle(/^Bước 3: /);
    expect(await blockingA11yViolations(page), "/onboarding step 3").toEqual([]);
    await onboarding.fillPlay(PLAY);
    await onboarding.continue();
    await expect(onboarding.stepHeading("Xem lại")).toBeVisible();
    await expect(page).toHaveTitle(/^Bước 4: /);
    expect(await blockingA11yViolations(page), "/onboarding review").toEqual([]);
  });
});
