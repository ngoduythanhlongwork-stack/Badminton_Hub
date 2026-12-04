import type { Locator, Page } from "@playwright/test";

/** Page Object for the public landing page `/`. */
export class LandingPage {
  readonly #page: Page;

  constructor(page: Page) {
    this.#page = page;
  }

  async goto(): Promise<void> {
    await this.#page.goto("/");
  }

  headings(): Locator {
    return this.#page.getByRole("heading", { level: 1 });
  }

  findMatchesLink(): Locator {
    return this.#page.getByRole("link", { name: "Tìm kèo", exact: true }).first();
  }

  registerLink(): Locator {
    return this.#page.getByRole("link", { name: "Đăng ký", exact: true }).first();
  }
}
