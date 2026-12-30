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

  quickPlayLink(): Locator {
    return this.#page.getByRole("link", { name: "Chơi nhanh", exact: true });
  }

  /** The silent clip recorded from the game. */
  clip(): Locator {
    return this.#page.locator('video[src$="huyen-thoai-san-cau-intro.mp4"]');
  }

  stopClipButton(): Locator {
    return this.#page.getByRole("button", { name: "Tạm dừng đoạn phim" });
  }

  startClipButton(): Locator {
    return this.#page.getByRole("button", { name: "Phát đoạn phim" });
  }

  clipIsPaused(): Promise<boolean> {
    return this.clip().evaluate((video: HTMLVideoElement) => video.paused);
  }

  /** False where the browser under test was built without H.264, as some Chromium builds are. */
  clipCanPlay(): Promise<boolean> {
    return this.clip().evaluate((video: HTMLVideoElement) => video.canPlayType('video/mp4; codecs="avc1.42E01E"') !== "");
  }

  /** The film about the product, under the first screen. */
  film(): Locator {
    return this.#page.locator('video[src$="badminton-hub-film.mp4"]');
  }

  stopFilmButton(): Locator {
    return this.#page.getByRole("button", { name: "Tạm dừng phim giới thiệu" });
  }

  soundOnButton(): Locator {
    return this.#page.getByRole("button", { name: "Bật tiếng" });
  }

  soundOffButton(): Locator {
    return this.#page.getByRole("button", { name: "Tắt tiếng" });
  }

  filmState(): Promise<{ paused: boolean; muted: boolean; time: number }> {
    return this.film().evaluate((video: HTMLVideoElement) => ({ paused: video.paused, muted: video.muted, time: video.currentTime }));
  }

  async scrollToTop(): Promise<void> {
    await this.#page.evaluate(() => window.scrollTo(0, 0));
  }
}
