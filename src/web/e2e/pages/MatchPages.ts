import type { Locator, Page } from "@playwright/test";

/** Page Objects for match and venue discovery (F5). Tests use semantic actions only. */

export class MatchesPage {
  constructor(private readonly page: Page) {}

  async goto(search = ""): Promise<void> {
    await this.page.goto(`/matches${search}`);
  }

  private main(): Locator {
    return this.page.getByRole("main");
  }

  /** The titles of the listed matches (not the recommendations), top to bottom. */
  async listedTitles(): Promise<string[]> {
    const list = this.main().getByRole("region", {
      name: /^Kèo (sắp diễn ra|khớp bộ lọc)$/,
    });
    return list.getByRole("article").getByRole("link").allTextContents();
  }

  listedMatch(title: string): Locator {
    return this.main()
      .getByRole("region", { name: /^Kèo (sắp diễn ra|khớp bộ lọc)$/ })
      .getByRole("article")
      .filter({ hasText: title });
  }

  async openMatch(title: string): Promise<void> {
    await this.main().getByRole("link", { name: title, exact: true }).first().click();
  }

  async filterByArea(area: string): Promise<void> {
    await this.main()
      .getByText(/^Bộ lọc/)
      .click();
    await this.main().getByRole("combobox", { name: "Khu vực", exact: true }).selectOption(area);
    await this.main().getByRole("button", { name: "Áp dụng" }).click();
  }

  /** Scrolls to the end of the list until no more pages load. */
  async scrollToEnd(): Promise<void> {
    const more = this.main().getByRole("button", {
      name: /Xem thêm kèo|Đang tải thêm kèo/,
    });
    for (let i = 0; i < 10 && (await more.count()) > 0; i += 1) {
      await this.page.mouse.wheel(0, 20_000);
      await this.page.waitForTimeout(300);
    }
  }

  recommendations(): Locator {
    return this.main().getByRole("region", { name: "Gợi ý cho bạn" });
  }

  emptyMessage(): Locator {
    return this.main().getByText(/^Không có kèo nào khớp bộ lọc này$|^Chưa có kèo nào sắp diễn ra$/);
  }

  /** A listed match's filled level-ruler cells and its seats (decorative drawings: data attributes). */
  rulerFilled(title: string): Locator {
    return this.listedMatch(title).getByTestId("level-ruler").locator("[data-on]");
  }

  seats(title: string): Locator {
    return this.listedMatch(title).getByTestId("seats").locator("i");
  }

  takenSeats(title: string): Locator {
    return this.listedMatch(title).getByTestId("seats").locator("[data-taken]");
  }
}

export class MatchDetailPage {
  constructor(private readonly page: Page) {}

  async goto(id: string): Promise<void> {
    await this.page.goto(`/matches/${id}`);
  }

  title(): Locator {
    return this.page.getByRole("heading", { level: 1 });
  }

  /** The Host's way to the match's management page, at the top of their own match. */
  manageLink(): Locator {
    return this.page.getByRole("main").getByRole("link", { name: "Quản lý kèo" });
  }

  status(name: string): Locator {
    return this.page.getByRole("main").getByText(name, { exact: true }).first();
  }

  /** The value beside a term in the facts list, e.g. fact("Thời gian"). */
  fact(term: string): Locator {
    // A description list has no role that ties a term to its value, and the Host's summary has its own
    // "Trình độ" row, so: the facts list by test id, then CSS for its rows (each a div with one dt and one dd).
    const row = this.page
      .getByTestId("match-facts")
      .locator(":scope > div")
      .filter({
        has: this.page.getByRole("term").getByText(term, { exact: true }),
      });
    return row.getByRole("definition");
  }

  host(): Locator {
    return this.page.getByRole("complementary", { name: "Host" });
  }

  text(content: string | RegExp): Locator {
    return this.page.getByRole("main").getByText(content);
  }

  /** The cells of the six-cell level ruler beside "Trình độ" that the match's range fills (decorative: CSS). */
  levelRulerFilled(): Locator {
    return this.page.getByTestId("match-facts").getByTestId("level-ruler").locator("[data-on]");
  }

  /** Tách in the join panel, by pose ("cheer" after a confirmed join, "wait" while the Host decides). */
  mascot(pose?: "wave" | "cheer" | "wait"): Locator {
    return this.joinPanel().locator(pose ? `[data-mascot="${pose}"]` : "[data-mascot]");
  }

  /** The joining panel (F6): what the player can do about this match, from the server's state. */
  joinPanel(): Locator {
    return this.page.getByRole("region", { name: "Tham gia kèo" });
  }

  /** How to reach the Host: there only for people the API lets see it (MA-BR12). */
  contact(): Locator {
    return this.joinPanel().getByTestId("host-contact");
  }

  /** On a phone, the way from the top of the page down to the contact. */
  contactJump(): Locator {
    return this.page.getByRole("main").getByRole("link", { name: "Liên hệ Host" });
  }

  joinButton(): Locator {
    return this.joinPanel().getByRole("button", { name: /^(Tham gia|Xin tham gia)$/ });
  }

  async join(): Promise<void> {
    await this.joinButton().click();
  }

  /** Opens the inline cancel panel ("Hủy tham gia", or "Rút yêu cầu" while waiting for the Host). */
  async openCancel(): Promise<void> {
    await this.joinPanel()
      .getByRole("button", { name: /^(Hủy tham gia|Rút yêu cầu)$/ })
      .click();
  }

  /** Picks a preset reason, or "Lý do khác" with its text, and confirms. */
  async confirmCancel(reason: string, otherText?: string): Promise<void> {
    const panel = this.joinPanel();
    await panel.getByRole("radio", { name: reason, exact: true }).check();
    if (otherText !== undefined) await panel.getByRole("textbox", { name: "Lý do của bạn" }).fill(otherText);
    await panel.getByRole("button", { name: /^Xác nhận (hủy|rút)$/ }).click();
  }
}

export class VenuesPage {
  constructor(private readonly page: Page) {}

  async goto(search = ""): Promise<void> {
    await this.page.goto(`/venues${search}`);
  }

  async openVenue(name: string): Promise<void> {
    await this.page.getByRole("main").getByRole("link", { name, exact: true }).first().click();
  }

  async showMatchesInArea(area: string): Promise<void> {
    await this.page
      .getByRole("main")
      .getByRole("link", { name: `Xem kèo ở ${area}` })
      .click();
  }

  heading(): Locator {
    return this.page.getByRole("heading", { level: 1 });
  }
}
