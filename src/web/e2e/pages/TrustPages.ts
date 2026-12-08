import type { Locator, Page } from "@playwright/test";

/** Page Objects for the match room, post-match reviews and the report panel (F9). Tests use semantic actions only. */

/**
 * The inline report panel, the same wherever it opens (a message, a player, a match): a reason tile,
 * what happened, then "Gửi báo cáo".
 */
export class ReportPanel {
  constructor(private readonly scope: Locator) {}

  async send(reason: string, description: string): Promise<void> {
    await this.scope.getByRole("radio", { name: reason, exact: true }).check();
    await this.scope.getByRole("textbox", { name: "Chuyện gì đã xảy ra" }).fill(description);
    await this.scope.getByRole("button", { name: "Gửi báo cáo" }).click();
  }
}

export class RoomPage {
  constructor(private readonly page: Page) {}

  async goto(matchId: string): Promise<void> {
    await this.page.goto(`/matches/${matchId}/room`);
  }

  heading(): Locator {
    return this.page.getByRole("heading", { level: 1 });
  }

  /** The conversation, oldest at the top. */
  log(): Locator {
    return this.page.getByRole("log", { name: "Tin nhắn" });
  }

  message(text: string): Locator {
    return this.log().getByRole("listitem").filter({ hasText: text });
  }

  composer(): Locator {
    return this.page.getByRole("textbox", { name: "Tin nhắn" });
  }

  async send(text: string): Promise<void> {
    await this.composer().fill(text);
    await this.page.getByRole("button", { name: "Gửi", exact: true }).click();
  }

  async showOlder(): Promise<void> {
    await this.page.getByRole("button", { name: "Xem tin cũ hơn" }).click();
  }

  /** Why the room is closed to this account, when it is. */
  closed(): Locator {
    return this.page.getByRole("main").getByText("Phòng chat chỉ dành cho Host và người đã tham gia kèo.");
  }

  async openReport(text: string): Promise<ReportPanel> {
    const item = this.message(text);
    await item.getByRole("button", { name: /^Báo cáo/ }).click();
    return new ReportPanel(item);
  }

  notice(): Locator {
    return this.page.getByRole("main").getByRole("status").filter({ hasText: /\S/ }).first();
  }
}

export class ReviewPage {
  constructor(private readonly page: Page) {}

  async goto(matchId: string): Promise<void> {
    await this.page.goto(`/matches/${matchId}/review`);
  }

  heading(): Locator {
    return this.page.getByRole("heading", { level: 1 });
  }

  /** One of the two questions about the match ("Kèo hôm đó thế nào?", "Host tổ chức thế nào?"), answered with a word. */
  async rate(question: string, answer: string): Promise<void> {
    await this.page.getByRole("group", { name: question }).getByRole("radio", { name: answer, exact: true }).check();
  }

  /** The block about one player who was there. */
  player(name: string): Locator {
    return this.page.getByRole("main").getByRole("group", { name });
  }

  async judgeSkill(name: string, answer: string): Promise<void> {
    await this.player(name).getByRole("radio", { name: answer, exact: true }).check();
  }

  async tag(name: string, tag: string): Promise<void> {
    await this.player(name).getByRole("checkbox", { name: tag, exact: true }).check();
  }

  async submit(): Promise<void> {
    await this.page.getByRole("button", { name: "Gửi đánh giá" }).click();
  }

  /** The page's account of why there is nothing to review, when there is not. */
  note(text: string | RegExp): Locator {
    return this.page.getByRole("main").getByText(text);
  }
}
