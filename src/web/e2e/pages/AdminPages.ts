import { expect, type Locator, type Page } from "@playwright/test";

/*
 * Page Objects for the Admin console (F10) and the player's "Báo cáo của tôi". Queues are tables;
 * decisions happen on the detail page of what is being decided (an account, a case, a venue), in an
 * inline panel that asks for a reason and a confirmation.
 */

/** The Admin frame: its menu, and the header link only Admins see. */
export class AdminFrame {
  constructor(private readonly page: Page) {}

  headerLink(): Locator {
    return this.page.getByRole("banner").getByRole("link", { name: "Quản trị" });
  }

  menu(): Locator {
    return this.page.getByRole("navigation", { name: "Quản trị" });
  }

  notFound(): Locator {
    return this.page.getByRole("heading", { level: 1, name: "Không tìm thấy trang" });
  }
}

/** A queue: a status filter made of links, a table, and "Xem tiếp" for the next page. */
class Queue {
  constructor(protected readonly page: Page) {}

  heading(): Locator {
    return this.page.getByRole("heading", { level: 1 });
  }

  async filter(label: string): Promise<void> {
    await this.page.getByRole("navigation", { name: "Lọc theo trạng thái" }).getByRole("link", { name: label, exact: true }).click();
  }

  currentFilter(): Locator {
    return this.page.getByRole("navigation", { name: "Lọc theo trạng thái" }).locator('[aria-current="page"]');
  }

  table(): Locator {
    return this.page.getByRole("main").getByRole("table");
  }

  row(text: string): Locator {
    return this.table().getByRole("row").filter({ hasText: text });
  }

  /** Pages through the queue until a row with this text shows (queues are oldest first, so new rows sit at the end). */
  async findRow(text: string, maxPages = 20): Promise<Locator> {
    for (let page = 0; page < maxPages; page++) {
      if ((await this.row(text).count()) > 0) return this.row(text);
      const next = this.page.getByRole("link", { name: "Xem tiếp" });
      if ((await next.count()) === 0) break;
      await next.click();
      await this.table().waitFor();
    }
    return this.row(text);
  }
}

export class AdminOrganizersPage extends Queue {
  async goto(status?: string): Promise<void> {
    await this.page.goto(status ? `/admin/organizers?status=${status}` : "/admin/organizers");
  }

  /** Opens the account behind the application whose row shows `text` (its contact, say): the list has no names. */
  async openApplicant(text: string): Promise<void> {
    const row = await this.findRow(text);
    await row.getByRole("link").first().click();
  }
}

export class AdminCasesPage extends Queue {
  async goto(status?: string): Promise<void> {
    await this.page.goto(status ? `/admin/moderation?status=${status}` : "/admin/moderation");
  }
}

export class AdminVenuesPage extends Queue {
  async goto(status?: string): Promise<void> {
    await this.page.goto(status ? `/admin/venues?status=${status}` : "/admin/venues");
  }
}

/** An inline decision panel: the reason, any choice, then the confirm button. */
async function confirmWithReason(page: Page, open: string, reason: string, confirm: string, choice?: string): Promise<void> {
  await page.getByRole("main").getByRole("button", { name: open, exact: true }).click();
  if (choice) await page.getByRole("radio", { name: choice, exact: true }).check();
  await page.getByRole("textbox", { name: /^Lý do/ }).fill(reason);
  await page.getByRole("button", { name: confirm, exact: true }).click();
}

export class AdminAccountPage {
  constructor(private readonly page: Page) {}

  async goto(accountId: string): Promise<void> {
    await this.page.goto(`/admin/accounts/${accountId}`);
  }

  heading(): Locator {
    return this.page.getByRole("heading", { level: 1 });
  }

  /** "Đang hoạt động", "Bị hạn chế", "Đã khóa". */
  state(): Locator {
    return this.page.getByTestId("account-state");
  }

  /** The organizer application's status line. */
  application(): Locator {
    return this.page.getByTestId("organizer-application");
  }

  async approve(reason: string): Promise<void> {
    await confirmWithReason(this.page, "Duyệt đơn", reason, "Xác nhận duyệt");
  }

  async reject(reason: string): Promise<void> {
    await confirmWithReason(this.page, "Từ chối đơn", reason, "Xác nhận từ chối");
  }

  async changeState(choice: "Hoạt động" | "Hạn chế" | "Khóa", reason: string): Promise<void> {
    await this.stateToggle().click();
    await this.page.getByRole("radio", { name: choice, exact: true }).check();
    // Suspending warns before the confirmation: the player is signed out everywhere at once.
    if (choice === "Khóa") await expect(this.page.getByRole("main")).toContainText("bị đăng xuất ngay trên mọi thiết bị");
    await this.page.getByRole("textbox", { name: /^Lý do/ }).fill(reason);
    await this.page.getByRole("button", { name: "Xác nhận đổi trạng thái", exact: true }).click();
  }

  stateToggle(): Locator {
    return this.page.getByRole("main").getByRole("button", { name: "Đổi trạng thái", exact: true });
  }

  fieldError(): Locator {
    return this.page.getByRole("main").locator('[aria-invalid="true"]');
  }

  status(): Locator {
    return this.page.getByRole("main").getByRole("status").filter({ hasText: /\S/ }).first();
  }
}

export class AdminCasePage {
  constructor(private readonly page: Page) {}

  async goto(caseId: string): Promise<void> {
    await this.page.goto(`/admin/moderation/${caseId}`);
  }

  heading(): Locator {
    return this.page.getByRole("heading", { level: 1 });
  }

  /** What was reported, as the API summarises it. */
  subject(): Locator {
    return this.page.getByRole("region", { name: "Nội dung bị báo cáo" });
  }

  async assignToMe(): Promise<void> {
    await this.page.getByRole("button", { name: "Nhận xử lý" }).click();
  }

  /** `close` ticks "Đóng báo cáo…", offered only on cases a correction may follow (attendance, review). */
  async decide(decision: string, close: boolean): Promise<void> {
    await this.page.getByRole("main").getByRole("button", { name: "Ghi quyết định", exact: true }).click();
    await this.page.getByRole("textbox", { name: /^Quyết định/ }).fill(decision);
    if (close) await this.page.getByRole("checkbox", { name: /^Đóng báo cáo/ }).check();
    await this.page.getByRole("button", { name: "Xác nhận quyết định", exact: true }).click();
  }

  caseStatus(): Locator {
    return this.page.getByTestId("case-status");
  }

  /** The audit timeline, oldest first. */
  auditEntries(): Locator {
    return this.page.getByRole("list", { name: "Lịch sử xử lý" }).getByRole("listitem");
  }
}

export type VenueFields = {
  name: string;
  address?: string;
  area?: string;
  latitude?: string;
  longitude?: string;
  openingHours?: string;
  courts?: string;
};

export class AdminVenueFormPage {
  constructor(private readonly page: Page) {}

  async gotoNew(): Promise<void> {
    await this.page.goto("/admin/venues/new");
  }

  heading(): Locator {
    return this.page.getByRole("heading", { level: 1 });
  }

  async fill(fields: VenueFields): Promise<void> {
    const form = this.page.getByRole("main");
    await form.getByLabel("Tên sân", { exact: true }).fill(fields.name);
    if (fields.address !== undefined) await form.getByLabel("Địa chỉ", { exact: true }).fill(fields.address);
    if (fields.area !== undefined) await form.getByLabel("Khu vực", { exact: true }).fill(fields.area);
    if (fields.latitude !== undefined) await form.getByLabel("Vĩ độ", { exact: true }).fill(fields.latitude);
    if (fields.longitude !== undefined) await form.getByLabel("Kinh độ", { exact: true }).fill(fields.longitude);
    if (fields.openingHours !== undefined) await form.getByLabel("Giờ mở cửa", { exact: true }).fill(fields.openingHours);
    if (fields.courts !== undefined) await form.getByLabel("Các sân", { exact: true }).fill(fields.courts);
  }

  async save(): Promise<void> {
    await this.page.getByRole("button", { name: "Lưu nháp" }).click();
  }

  async publish(): Promise<void> {
    await this.publishButton().click();
  }

  publishButton(): Locator {
    return this.page.getByRole("main").getByRole("button", { name: "Đăng sân", exact: true });
  }

  /** What a draft still needs before it can be published. */
  publishMissing(): Locator {
    return this.page.getByTestId("publish-missing");
  }

  /** Hiding asks for a confirmation (the API takes no reason): matches already made there keep it. */
  async hide(): Promise<void> {
    await this.page.getByRole("main").getByRole("button", { name: "Ẩn sân", exact: true }).click();
    await this.page.getByRole("button", { name: "Xác nhận ẩn sân", exact: true }).click();
  }

  /** "Nháp", "Đã đăng", "Đã ẩn". */
  venueStatus(): Locator {
    return this.page.getByTestId("venue-status");
  }

  alert(): Locator {
    return this.page.getByRole("main").getByRole("alert");
  }

  status(): Locator {
    return this.page.getByRole("main").getByRole("status").filter({ hasText: /\S/ }).first();
  }
}

export class AdminMetricsPage {
  constructor(private readonly page: Page) {}

  async goto(): Promise<void> {
    await this.page.goto("/admin/metrics");
  }

  heading(): Locator {
    return this.page.getByRole("heading", { level: 1 });
  }

  /** The value cell of a metric row, by its label. */
  value(label: string): Locator {
    return this.page
      .getByRole("row")
      .filter({ has: this.page.getByRole("rowheader", { name: label, exact: true }) })
      .getByRole("cell")
      .first();
  }
}

/** "Báo cáo của tôi" (/reports): cases the player sent or that are about them, with the appeal. */
export class MyReportsPage {
  constructor(private readonly page: Page) {}

  async goto(): Promise<void> {
    await this.page.goto("/reports");
  }

  heading(): Locator {
    return this.page.getByRole("heading", { level: 1 });
  }

  /** One case, by the text it shows (a reason label, the match title…). */
  item(text: string | RegExp): Locator {
    return this.page.getByRole("main").getByRole("listitem").filter({ hasText: text });
  }

  async appeal(item: Locator, reason: string): Promise<void> {
    await item.getByRole("button", { name: /^Kháng nghị/ }).click();
    await item.getByRole("textbox", { name: /^Lý do kháng nghị/ }).fill(reason);
    await item.getByRole("button", { name: "Gửi kháng nghị", exact: true }).click();
  }
}
