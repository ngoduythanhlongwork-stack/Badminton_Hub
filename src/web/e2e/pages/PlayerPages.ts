import type { Locator, Page } from "@playwright/test";
import { ReportPanel } from "./TrustPages";

/** Page Objects for onboarding, profile, public player page and settings (F4). Tests use semantic actions only. */

export type About = { name: string; day: string; month: string; year: string; gender?: string };
export type Level = { experience: string; level: string };
export type Play = { formats: string[]; styles: string[]; periods: string[]; area: string };

export class OnboardingPage {
  constructor(private readonly page: Page) {}

  async goto(): Promise<void> {
    await this.page.goto("/onboarding");
  }

  stepHeading(title: string): Locator {
    return this.page.getByRole("heading", { level: 2, name: title, exact: true });
  }

  displayName(): Locator {
    return this.page.getByLabel("Tên hiển thị", { exact: true });
  }

  async fillAbout({ name, day, month, year, gender }: About): Promise<void> {
    await this.displayName().fill(name);
    await this.page.getByLabel("Ngày", { exact: true }).fill(day);
    await this.page.getByLabel("Tháng", { exact: true }).fill(month);
    await this.page.getByLabel("Năm", { exact: true }).fill(year);
    if (gender) await this.page.getByRole("radio", { name: gender, exact: true }).check();
  }

  async fillLevel({ experience, level }: Level): Promise<void> {
    await this.page.getByRole("radio", { name: experience, exact: true }).check();
    await this.page.getByRole("radio", { name: level, exact: true }).check();
  }

  async fillPlay({ formats, styles, periods, area }: Play): Promise<void> {
    for (const name of [...formats, ...styles, ...periods]) await this.page.getByRole("checkbox", { name, exact: true }).check();
    await this.page.getByLabel("Khu vực bạn hay chơi", { exact: true }).fill(area);
  }

  async continue(): Promise<void> {
    await this.page.getByRole("button", { name: "Lưu và tiếp tục" }).click();
  }

  async complete(): Promise<void> {
    await this.page.getByRole("button", { name: "Hoàn tất hồ sơ" }).click();
  }

  fieldError(text: string): Locator {
    return this.page.getByRole("main").getByText(text);
  }
}

export class ProfilePage {
  constructor(private readonly page: Page) {}

  async goto(): Promise<void> {
    await this.page.goto("/profile");
  }

  name(displayName: string): Locator {
    return this.page.getByRole("heading", { level: 1, name: displayName });
  }

  status(): Locator {
    return this.page.getByRole("main").getByRole("status");
  }

  /** The private details list: "Khu vực" → its value, and so on. */
  detail(term: string): Locator {
    return this.page
      .getByRole("main")
      .getByRole("term")
      .filter({ hasText: new RegExp(`^${term}$`) })
      .locator("xpath=following-sibling::dd[1]");
  }

  async edit(): Promise<void> {
    await this.page.getByRole("link", { name: "Sửa hồ sơ" }).click();
  }

  async openPublicProfile(): Promise<void> {
    await this.page.getByRole("link", { name: "Xem hồ sơ công khai" }).click();
    await this.page.waitForURL(/\/players\/[^/]+$/);
  }

  /** The value under one of the summary's labels (Trình độ, Độ tin cậy, Đã chơi). */
  fact(term: string): Locator {
    return this.detail(term);
  }

  /** The digits on the "Đã chơi" flip board. Drawn by CSS from data attributes: the board has no text or role. */
  boardDigits(): Locator {
    return this.fact("Đã chơi").getByTestId("score-board").locator("[data-digit]");
  }

  /** The level insignia's lines; dashed while the level still waits on post-match feedback. Decorative, so CSS. */
  dashedLevelLines(): Locator {
    return this.fact("Trình độ").locator("svg path[stroke-dasharray]");
  }

  firstMatchInvite(): Locator {
    return this.page.getByRole("main").getByText("Kèo đầu tiên của bạn sẽ được đếm ở đây.");
  }

  /** The drawn avatar in the profile header, by its preset code (decorative: no role, so a data attribute). */
  avatar(code: string): Locator {
    return this.page.getByRole("main").locator(`[data-avatar="${code}"]`);
  }

  badges(): Locator {
    return this.page.getByRole("region", { name: "Huy hiệu sân" });
  }

  /** One badge card by its name, e.g. badge("Kèo đầu tiên"). */
  badge(name: string): Locator {
    return this.badges()
      .getByRole("listitem")
      .filter({ has: this.page.getByRole("heading", { name, exact: true }) });
  }
}

export class EditProfilePage {
  constructor(private readonly page: Page) {}

  async chooseLevel(level: string): Promise<void> {
    await this.page.getByRole("radio", { name: level, exact: true }).check();
  }

  async setArea(area: string): Promise<void> {
    await this.page.getByLabel("Khu vực bạn hay chơi", { exact: true }).fill(area);
  }

  dateOfBirthIsFixed(): Locator {
    return this.page.getByText("Đã xác nhận khi hoàn tất hồ sơ nên không đổi được.");
  }

  async save(): Promise<void> {
    await this.page.getByRole("button", { name: "Lưu hồ sơ" }).click();
  }

  async goto(): Promise<void> {
    await this.page.goto("/profile/edit");
  }

  /** "Chữ cái đầu" or one of the eight drawn avatars ("Vợt", "Giày", …). */
  async chooseAvatar(label: string): Promise<void> {
    await this.page.getByRole("group", { name: "Hình đại diện" }).getByRole("radio", { name: label, exact: true }).check();
  }

  async showBadges(on: boolean): Promise<void> {
    await this.page.getByRole("checkbox", { name: "Hiện huy hiệu trên hồ sơ công khai" }).setChecked(on);
  }
}

export class PlayerPage {
  constructor(private readonly page: Page) {}

  async goto(playerId: string): Promise<void> {
    await this.page.goto(`/players/${playerId}`);
  }

  name(displayName: string): Locator {
    return this.page.getByRole("heading", { level: 1, name: displayName });
  }

  /** The value shown under one of the summary's labels (Trình độ, Độ tin cậy, Đã chơi). */
  fact(term: string): Locator {
    return this.page
      .getByRole("main")
      .getByRole("term")
      .filter({ hasText: new RegExp(`^${term}$`) })
      .locator("xpath=following-sibling::dd[1]");
  }

  notFound(): Locator {
    return this.page.getByRole("heading", { level: 1, name: "Không tìm thấy người chơi" });
  }

  avatar(code: string): Locator {
    return this.page.getByRole("main").locator(`[data-avatar="${code}"]`);
  }

  badges(): Locator {
    return this.page.getByRole("region", { name: "Huy hiệu sân" });
  }

  badge(name: string): Locator {
    return this.badges()
      .getByRole("listitem")
      .filter({ has: this.page.getByRole("heading", { name, exact: true }) });
  }

  /** "Chặn" opens a panel saying what a block does; the block happens on its confirmation (F9). */
  async block(): Promise<void> {
    await this.page.getByRole("main").getByRole("button", { name: /^Chặn/ }).click();
    await this.page.getByRole("button", { name: "Xác nhận chặn" }).click();
  }

  async unblock(): Promise<void> {
    await this.page
      .getByRole("main")
      .getByRole("button", { name: /^Bỏ chặn/ })
      .click();
  }

  async openReport(): Promise<ReportPanel> {
    await this.page
      .getByRole("main")
      .getByRole("button", { name: /^Báo cáo/ })
      .click();
    return new ReportPanel(this.page.getByRole("main"));
  }

  status(): Locator {
    return this.page.getByRole("main").getByRole("status").filter({ hasText: /\S/ }).first();
  }
}

export class SettingsPage {
  constructor(private readonly page: Page) {}

  async goto(): Promise<void> {
    await this.page.goto("/settings");
  }

  emailReminders(): Locator {
    return this.page.getByRole("switch", { name: "Nhắc lịch kèo qua email" });
  }

  status(): Locator {
    return this.page.getByRole("main").getByRole("status");
  }

  blocked(name: string): Locator {
    return this.page.getByRole("main").getByRole("listitem").filter({ hasText: name });
  }

  async unblock(name: string): Promise<void> {
    await this.page.getByRole("button", { name: `Bỏ chặn ${name}` }).click();
  }

  noOneBlocked(): Locator {
    return this.page.getByText("Bạn chưa chặn ai.");
  }

  async logout(): Promise<void> {
    await this.page.getByRole("main").getByRole("button", { name: "Đăng xuất" }).click();
  }
}
