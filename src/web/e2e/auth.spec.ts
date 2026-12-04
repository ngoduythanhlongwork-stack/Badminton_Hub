/**
 * Auth — registration, email verification, login, password reset, logout (plan F3)
 *
 *   Journey     TC1  Positive — Register → link from Mailpit → verified → login → /onboarding (new player) with the account in the frame
 *               TC2  Negative — Wrong password shows a Vietnamese error and stays on /login
 *               TC3  Negative — /login?next=https://evil.example is ignored: a new player lands on /onboarding
 *               TC4  Positive — Forgot password → link → new password works, old one fails
 *               TC5  Positive — Logout (from Cài đặt), then /activity redirects to /login?next=%2Factivity
 *               TC6  Negative — Login before verifying offers "Gửi lại email xác minh", and it sends a new link
 *               TC7  Boundary — An 11-character password is refused on the client before any request
 *               TC8  Negative — An unknown verification token offers the resend form
 *
 *   Layout      TC9  Boundary — Each auth route: no horizontal scroll at 360px
 *               TC10 Positive — Each auth route: no serious or critical axe violations
 *
 * Needs the API on E2E_API_URL (default http://localhost:5080) with TRUSTED_PROXY_CIDRS=127.0.0.0/8
 * and email going to Mailpit. Every test uses a new email address, so the suite re-runs cleanly
 * without cleanup.
 */
import { createVerifiedAccount, PASSWORD, uniqueEmail } from "./support/accounts";
import { blockingA11yViolations } from "./support/a11y";
import { expectNoHorizontalOverflow, VIEWPORTS } from "./support/layout";
import { latestLink } from "./support/mailpit";
import { expect, test } from "./support/test";
import { AppFrame, ForgotPasswordPage, LoginPage, RegisterPage, ResetPasswordPage } from "./pages/AuthPages";

test.describe("Auth", () => {
  test("TC1 — Positive: register, verify by email, log in and land on onboarding", async ({ page }, testInfo) => {
    const email = uniqueEmail(testInfo);
    const register = new RegisterPage(page);
    await register.goto();
    await register.register(email, PASSWORD);
    await expect(register.checkInbox()).toBeVisible();

    await page.goto(await latestLink(email, "/verify-email"));
    await expect(page).toHaveURL(/\/login\?verified=1$/);
    const login = new LoginPage(page);
    await expect(login.status()).toContainText("Email đã được xác minh");

    await login.login(email, PASSWORD);
    // A new account has no profile yet, so login without ?next= goes to onboarding (plan F4).
    await expect(page).toHaveURL(/\/onboarding$/);
    await expect(new AppFrame(page).account(email)).toBeVisible();
  });

  test("TC2 — Negative: wrong password shows a Vietnamese error and stays on /login", async ({ page }) => {
    const { email } = await createVerifiedAccount(page);
    const login = new LoginPage(page);
    await login.goto();
    await login.login(email, "mat-khau-sai-hoan-toan");
    await expect(login.alert()).toContainText("Email hoặc mật khẩu không đúng.");
    await expect(page).toHaveURL(/\/login$/);
  });

  test("TC3 — Negative: an off-site next is ignored after login", async ({ page }) => {
    const { email, password } = await createVerifiedAccount(page);
    const login = new LoginPage(page);
    await login.goto("https://evil.example");
    await login.login(email, password);
    await expect(page).toHaveURL(/^http:\/\/localhost:\d+\/onboarding$/);
  });

  test("TC4 — Positive: a reset link sets a new password; the old one stops working", async ({ page }) => {
    const { email, password } = await createVerifiedAccount(page);
    const since = Date.now();
    const forgot = new ForgotPasswordPage(page);
    await forgot.goto();
    await forgot.request(email);
    await expect(forgot.confirmation()).toContainText("có tài khoản, chúng tôi đã gửi tới đó liên kết đặt lại mật khẩu");

    await page.goto(await latestLink(email, "/reset-password", since));
    const newPassword = "mat-khau-moi-cua-toi-2026";
    await new ResetPasswordPage(page).setPassword(newPassword);
    await expect(page).toHaveURL(/\/login\?reset=1$/);

    const login = new LoginPage(page);
    await login.login(email, password);
    await expect(login.alert()).toContainText("Email hoặc mật khẩu không đúng.");
    await login.login(email, newPassword);
    await expect(page).toHaveURL(/\/onboarding$/);
  });

  test("TC5 — Positive: after logout a private page asks to log in again", async ({ page }) => {
    const { email, password } = await createVerifiedAccount(page);
    const login = new LoginPage(page);
    await login.goto();
    await login.login(email, password);
    await expect(page).toHaveURL(/\/onboarding$/);

    await new AppFrame(page).logout();
    await expect(page).toHaveURL(/\/login\?logged-out=1$/);
    await expect(login.status()).toContainText("Bạn đã đăng xuất.");
    await page.goto("/activity");
    await expect(page).toHaveURL(/\/login\?next=%2Factivity$/);
  });

  test("TC6 — Negative: logging in before verifying offers a new verification email", async ({ page }, testInfo) => {
    const email = uniqueEmail(testInfo);
    await new RegisterPage(page).goto();
    await new RegisterPage(page).register(email, PASSWORD);
    await expect(new RegisterPage(page).checkInbox()).toBeVisible();

    const since = Date.now();
    const login = new LoginPage(page);
    await login.goto();
    await login.login(email, PASSWORD);
    await expect(login.alert()).toContainText("xác minh email");
    await login.resendVerification().click();
    await expect(login.status()).toContainText("Đã gửi lại email xác minh");
    expect(await latestLink(email, "/verify-email", since)).toMatch(/^\/verify-email\?token=/);
  });

  test("TC7 — Boundary: an 11-character password is refused before anything is sent", async ({ page }, testInfo) => {
    const requests: string[] = [];
    page.on("request", (request) => {
      if (request.method() === "POST") requests.push(request.url());
    });
    const register = new RegisterPage(page);
    await register.goto();
    await register.register(uniqueEmail(testInfo), "12345678901");
    await expect(register.passwordError()).toBeVisible();
    expect(requests).toEqual([]);
  });

  test("TC8 — Negative: an unknown verification token offers to send a new link", async ({ page }) => {
    await page.goto("/verify-email?token=not-a-real-token");
    await expect(page.getByRole("main").getByRole("alert")).toContainText("Liên kết không hợp lệ hoặc đã hết hạn");
    await expect(page.getByRole("button", { name: "Gửi lại email xác minh" })).toBeVisible();
  });
});

const ROUTES = ["/register", "/login", "/verify-email", "/forgot-password", "/reset-password", "/matches"];

test.describe("Auth — mobile 360px", () => {
  test.use({ viewport: VIEWPORTS.mobile });

  for (const route of ROUTES) {
    test(`TC9 — Boundary: no horizontal scroll on ${route}`, async ({ page }) => {
      await page.goto(route);
      await expectNoHorizontalOverflow(page);
    });

    test(`TC10 — Positive: no serious or critical axe violations on ${route}`, async ({ page }) => {
      await page.goto(route);
      expect(await blockingA11yViolations(page)).toEqual([]);
    });
  }
});
