import type { Locator, Page } from "@playwright/test";
import { TransferConfirmation } from "./PaymentPages";

/** Page Objects for the Host's screens (F7): the organizer application, the match form and match management. */

export class OrganizerPage {
  constructor(private readonly page: Page) {}

  async goto(): Promise<void> {
    await this.page.goto("/profile/organizer");
  }

  /** Where the application stands: the section under the page title. */
  status(): Locator {
    return this.page.getByRole("region", { name: "Đơn tổ chức kèo" });
  }

  async apply(reason: string, contact: string): Promise<void> {
    await this.page.getByRole("textbox", { name: "Vì sao bạn muốn tổ chức kèo" }).fill(reason);
    await this.page.getByRole("textbox", { name: "Cách Admin liên hệ với bạn" }).fill(contact);
    await this.page.getByRole("button", { name: "Gửi đơn" }).click();
  }

  /** A field by its label; its problem is its accessible description (aria-describedby). */
  field(name: string): Locator {
    return this.page.getByRole("textbox", { name });
  }

  createMatchLink(): Locator {
    return this.page.getByRole("main").getByRole("link", { name: "Tạo kèo" });
  }
}

export type MatchDetails = {
  title: string;
  description: string;
  format: string;
  style: string;
  date: string;
  start: string;
  end: string;
  minLevel: string;
  maxLevel: string;
  capacity: number;
  joinMode: string;
  hostPlays: boolean;
  rules: string;
  attest: boolean;
  /** Money (F8), in đồng. A fee of 0 is a free match. */
  fee?: number;
  deposit?: number;
  recipient?: string;
  instructions?: string;
};

export const DEFAULT_DETAILS: MatchDetails = {
  title: "Giao lưu đánh đôi tối thứ Sáu",
  description: "Kèo giao lưu vui vẻ, đổi cặp sau mỗi set.",
  format: "Đánh đôi",
  style: "Giao lưu",
  date: "",
  start: "19:00",
  end: "21:00",
  minLevel: "Mới chơi+",
  maxLevel: "Khá",
  capacity: 8,
  joinMode: "Vào ngay",
  hostPlays: true,
  rules: "Đến trước 10 phút để khởi động.",
  attest: true,
};

/** /matches/new and /matches/[id]/edit: choose a venue by area, then the match's details. */
export class MatchFormPage {
  constructor(private readonly page: Page) {}

  async gotoNew(): Promise<void> {
    await this.page.goto("/matches/new");
  }

  async gotoEdit(matchId: string): Promise<void> {
    await this.page.goto(`/matches/${matchId}/edit`);
  }

  /** Searches the venues of an area and picks the one with this id's link (venue names repeat in E2E). */
  async chooseVenue(area: string, venueName: string): Promise<void> {
    await this.page.getByRole("combobox", { name: "Khu vực" }).fill(area);
    await this.page.getByRole("button", { name: "Tìm sân" }).click();
    await this.page
      .getByRole("list", { name: "Sân trong khu vực" })
      .getByRole("listitem")
      .filter({ hasText: venueName })
      .getByRole("link", { name: /^Chọn sân/ })
      .click();
  }

  async fill(details: Partial<MatchDetails>): Promise<void> {
    const form = this.form();
    const d = details;
    if (d.title !== undefined) await form.getByRole("textbox", { name: "Tên kèo" }).fill(d.title);
    if (d.description !== undefined) await form.getByRole("textbox", { name: "Mô tả" }).fill(d.description);
    if (d.format) await form.getByRole("radio", { name: d.format, exact: true }).check();
    if (d.style) await form.getByRole("radio", { name: new RegExp(`^${d.style}`) }).check();
    if (d.date) await form.getByLabel("Ngày", { exact: true }).fill(d.date);
    if (d.start) await form.getByLabel("Bắt đầu", { exact: true }).fill(d.start);
    if (d.end) await form.getByLabel("Kết thúc", { exact: true }).fill(d.end);
    if (d.minLevel) await form.getByRole("combobox", { name: "Trình độ từ" }).selectOption({ label: d.minLevel });
    if (d.maxLevel) await form.getByRole("combobox", { name: "Trình độ đến" }).selectOption({ label: d.maxLevel });
    if (d.capacity !== undefined) await form.getByRole("spinbutton", { name: "Số người tối đa" }).fill(String(d.capacity));
    if (d.joinMode) await form.getByRole("radio", { name: new RegExp(`^${d.joinMode}`) }).check();
    if (d.hostPlays !== undefined) await form.getByRole("checkbox", { name: /Tôi cũng chơi/ }).setChecked(d.hostPlays);
    if (d.rules !== undefined) await form.getByRole("textbox", { name: "Luật kèo" }).fill(d.rules);
    if (d.attest !== undefined) await form.getByRole("checkbox", { name: /Tôi đã đặt sân/ }).setChecked(d.attest);
    if (d.fee !== undefined) await form.getByRole("spinbutton", { name: "Phí mỗi người" }).fill(String(d.fee));
    if (d.deposit !== undefined) await form.getByRole("spinbutton", { name: "Tiền cọc khi tham gia" }).fill(String(d.deposit));
    if (d.recipient !== undefined) await form.getByRole("textbox", { name: "Tài khoản nhận tiền" }).fill(d.recipient);
    if (d.instructions !== undefined) await form.getByRole("textbox", { name: "Hướng dẫn chuyển khoản" }).fill(d.instructions);
  }

  async saveDraft(): Promise<void> {
    await this.form()
      .getByRole("button", { name: /^Lưu (nháp|thay đổi)$/ })
      .click();
  }

  /** On a published match only description and capacity change. */
  async updatePublished(description: string, capacity: number): Promise<void> {
    const form = this.form();
    await form.getByRole("textbox", { name: "Mô tả" }).fill(description);
    await form.getByRole("spinbutton", { name: "Số người tối đa" }).fill(String(capacity));
    await form.getByRole("button", { name: "Lưu thay đổi" }).click();
  }

  form(): Locator {
    return this.page.getByRole("form", { name: "Thông tin kèo" });
  }

  /** The problem shown with a field (its accessible description). */
  field(role: "textbox" | "spinbutton" | "combobox", name: string): Locator {
    return this.form().getByRole(role, { name });
  }

  formMessage(): Locator {
    return this.form().getByRole("alert");
  }
}

export type ParticipantGroup = "Chờ duyệt" | "Đã tham gia" | "Đã rời hoặc không nhận";

/** /matches/[id]/manage: a draft's review and publishing, or a published match's people. */
export class ManageMatchPage {
  constructor(private readonly page: Page) {}

  async goto(matchId: string): Promise<void> {
    await this.page.goto(`/matches/${matchId}/manage`);
  }

  title(): Locator {
    return this.page.getByRole("heading", { level: 1 });
  }

  state(): Locator {
    return this.page.getByTestId("manage-state");
  }

  async publish(): Promise<void> {
    await this.page.getByRole("button", { name: "Đăng kèo" }).click();
  }

  editLink(): Locator {
    return this.page.getByRole("main").getByRole("link", { name: /^(Sửa nháp|Sửa mô tả và số chỗ)$/ });
  }

  group(name: ParticipantGroup): Locator {
    return this.page.getByRole("region", { name: new RegExp(`^${name}`) });
  }

  /** People who left or were not taken are folded away under a summary; open it to read them. */
  async showLeft(): Promise<void> {
    const group = this.group("Đã rời hoặc không nhận");
    // A <summary> has no ARIA role of its own; it is the group's visible name.
    if (!(await group.getByRole("listitem").first().isVisible())) await group.getByText(/^Đã rời hoặc không nhận/).click();
  }

  participant(name: string): Locator {
    return this.page.getByRole("main").getByRole("listitem").filter({ hasText: name });
  }

  /** The Host's answer to a player's transfer report, in the player's row (F8). */
  confirmation(name: string): TransferConfirmation {
    return new TransferConfirmation(this.participant(name));
  }

  /** Marks a player present or absent (F9); each row's buttons carry the player's name. */
  async attendance(name: string, answer: "Có mặt" | "Vắng"): Promise<void> {
    await this.participant(name)
      .getByRole("button", { name: `${answer} ${name}`, exact: true })
      .click();
  }

  /** The row's attendance line: "Có mặt", "Vắng", or when it opens. */
  attendanceState(name: string): Locator {
    return this.participant(name).getByTestId("attendance-state");
  }

  /** What the row says about the player's money: "Đã báo chuyển …", "Đã nhận …". */
  payment(name: string): Locator {
    return this.participant(name).getByTestId("payment-state");
  }

  async approve(name: string): Promise<void> {
    // Every row has the same buttons; each one's name carries its player ("Duyệt Vũ Minh Châu").
    await this.participant(name)
      .getByRole("button", { name: `Duyệt ${name}`, exact: true })
      .click();
  }

  /** "Từ chối" or "Mời ra", then a preset reason (or "Lý do khác" with text), then confirm. */
  async decline(name: string, action: "Từ chối" | "Mời ra", reason: string, otherText?: string): Promise<void> {
    const row = this.participant(name);
    await row.getByRole("button", { name: `${action} ${name}`, exact: true }).click();
    await row.getByRole("radio", { name: reason, exact: true }).check();
    if (otherText !== undefined) await row.getByRole("textbox", { name: "Lý do gửi người chơi" }).fill(otherText);
    await row.getByRole("button", { name: `Xác nhận ${action.toLowerCase()}` }).click();
  }

  async openCancel(): Promise<void> {
    await this.page.getByRole("button", { name: /^Hủy (kèo|nháp)$/ }).click();
  }

  cancelPanel(): Locator {
    return this.page.getByRole("region", { name: /^Hủy (kèo|nháp)/ });
  }

  async confirmCancel(reason: string): Promise<void> {
    const panel = this.cancelPanel();
    await panel.getByRole("radio", { name: reason, exact: true }).check();
    await panel.getByRole("button", { name: /^Xác nhận hủy/ }).click();
  }

  alert(): Locator {
    return this.page.getByRole("main").getByRole("alert");
  }

  /** What the last command did, said at the top of the page once the API has answered. */
  notice(): Locator {
    return this.page.getByRole("main").getByRole("status").filter({ hasText: /^Đã / });
  }
}
