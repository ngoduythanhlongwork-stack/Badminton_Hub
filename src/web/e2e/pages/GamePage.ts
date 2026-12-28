import type { Locator, Page, Response } from "@playwright/test";

/** Page Object for the HUYỀN THOẠI SÂN CẦU game at `/huyen-thoai-san-cau`: a static build, separate from the app's own pages. */
export class GamePage {
  static readonly path = "/huyen-thoai-san-cau";
  readonly #page: Page;

  constructor(page: Page) {
    this.#page = page;
  }

  async goto(): Promise<Response | null> {
    return this.#page.goto(GamePage.path);
  }

  quickPlayButton(): Locator {
    return this.#page.getByRole("button", { name: "Đánh nhanh" });
  }

  startButton(): Locator {
    return this.#page.getByRole("button", { name: "Vào trận" });
  }

  court(): Locator {
    return this.#page.locator("canvas");
  }
}
