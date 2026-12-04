import type { Locator, Page } from "@playwright/test";

/** Page Objects for the auth screens and the app frame (F3). Tests use semantic actions only. */

export class RegisterPage {
  constructor(private readonly page: Page) {}

  async goto(): Promise<void> {
    await this.page.goto("/register");
  }

  async register(email: string, password: string): Promise<void> {
    await this.page.getByLabel("Email", { exact: true }).fill(email);
    await this.page.getByLabel("Mật khẩu", { exact: true }).fill(password);
    await this.page.getByRole("button", { name: "Tạo tài khoản" }).click();
  }

  checkInbox(): Locator {
    return this.page.getByRole("heading", { name: "Kiểm tra hộp thư" });
  }

  passwordError(): Locator {
    return this.page.getByText("Mật khẩu cần ít nhất 12 ký tự.");
  }
}

export class LoginPage {
  constructor(private readonly page: Page) {}

  async goto(next?: string): Promise<void> {
    await this.page.goto(next === undefined ? "/login" : `/login?next=${encodeURIComponent(next)}`);
  }

  async login(email: string, password: string): Promise<void> {
    await this.page.getByLabel("Email", { exact: true }).fill(email);
    await this.page.getByLabel("Mật khẩu", { exact: true }).fill(password);
    await this.page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  }

  // Scoped to <main>: Next's route announcer is also role="alert".
  alert(): Locator {
    return this.page.getByRole("main").getByRole("alert");
  }

  status(): Locator {
    return this.page.getByRole("main").getByRole("status");
  }

  resendVerification(): Locator {
    return this.page.getByRole("button", { name: "Gửi lại email xác minh" });
  }
}

export class ForgotPasswordPage {
  constructor(private readonly page: Page) {}

  async goto(): Promise<void> {
    await this.page.goto("/forgot-password");
  }

  async request(email: string): Promise<void> {
    await this.page.getByLabel("Email", { exact: true }).fill(email);
    await this.page.getByRole("button", { name: "Gửi liên kết đặt lại" }).click();
  }

  confirmation(): Locator {
    return this.page.getByRole("main").getByRole("status");
  }
}

export class ResetPasswordPage {
  constructor(private readonly page: Page) {}

  async setPassword(password: string): Promise<void> {
    await this.page.getByLabel("Mật khẩu mới", { exact: true }).fill(password);
    await this.page.getByLabel("Nhập lại mật khẩu mới", { exact: true }).fill(password);
    await this.page.getByRole("button", { name: "Đổi mật khẩu" }).click();
  }
}

/** The signed-in frame around app pages: who is signed in (a link to their profile) and settings, where logout lives. */
export class AppFrame {
  constructor(private readonly page: Page) {}

  /** The link to the profile, named by the display name once the profile has one, else by the email. */
  account(name: string): Locator {
    return this.page.getByRole("banner").getByRole("link", { name: `${name}, hồ sơ của bạn`, exact: true });
  }

  async openSettings(): Promise<void> {
    await this.page.getByRole("banner").getByRole("link", { name: "Cài đặt" }).click();
  }

  async logout(): Promise<void> {
    await this.openSettings();
    await this.page.getByRole("main").getByRole("button", { name: "Đăng xuất" }).click();
  }
}
