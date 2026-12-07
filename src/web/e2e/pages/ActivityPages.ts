import type { Locator, Page } from "@playwright/test";

/** Page Objects for "Hoạt động", "Thông báo" and the header bell (F6). Tests use semantic actions only. */

export type ActivityView = "Sắp tới" | "Lịch sử" | "Tôi tổ chức";

export class ActivityPage {
  constructor(private readonly page: Page) {}

  async goto(view?: "upcoming" | "history" | "hosted"): Promise<void> {
    await this.page.goto(view ? `/activity?view=${view}` : "/activity");
  }

  async show(view: ActivityView): Promise<void> {
    await this.page.getByRole("navigation", { name: "Xem hoạt động" }).getByRole("link", { name: view }).click();
  }

  currentView(): Locator {
    return this.page.getByRole("navigation", { name: "Xem hoạt động" }).locator("[aria-current=page]");
  }

  /** A listed match by its title, in the list that is showing. */
  listedMatch(title: string): Locator {
    return this.page.getByRole("main").getByRole("listitem").filter({ hasText: title });
  }

  emptyState(): Locator {
    return this.page.getByTestId("activity-empty");
  }
}

export class NotificationsPage {
  constructor(private readonly page: Page) {}

  async goto(): Promise<void> {
    await this.page.goto("/notifications");
  }

  item(title: string): Locator {
    return this.page.getByRole("main").getByRole("listitem").filter({ hasText: title });
  }

  /** Opens a notification: an unread one is a button that marks it read, a read one a link; both lead to its page. */
  async open(title: string): Promise<void> {
    const item = this.item(title).first();
    await item.getByRole("button").or(item.getByRole("link")).first().click();
  }

  emptyState(): Locator {
    return this.page.getByTestId("notifications-empty");
  }
}

/** The signed-in header: the bell and "Hoạt động". */
export class AppHeader {
  constructor(private readonly page: Page) {}

  bell(): Locator {
    return this.page.getByRole("banner").getByRole("link", { name: /^Thông báo/ });
  }

  activity(): Locator {
    return this.page.getByRole("banner").getByRole("link", { name: "Hoạt động" });
  }
}
