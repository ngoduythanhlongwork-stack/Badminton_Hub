import type { Locator, Page } from "@playwright/test";

/** /participations/[id]/payment: what the player owes for one match, where to send it, and their reports. */
export class PaymentPage {
  constructor(private readonly page: Page) {}

  /**
   * With the match, as the join panel links it: right after joining the API may not have written the
   * amounts yet, and the page then shows "Đang chuẩn bị…" and reads again instead of "not found".
   */
  async goto(participationId: string, matchId?: string): Promise<void> {
    await this.page.goto(`/participations/${participationId}/payment${matchId ? `?match=${matchId}` : ""}`);
  }

  heading(): Locator {
    return this.page.getByRole("heading", { level: 1 });
  }

  /** The hold line ("Giữ chỗ đến …"), shown while the place waits on the deposit. */
  hold(): Locator {
    return this.page.getByTestId("hold");
  }

  /** One amount owed: "Tiền cọc" or "Tiền phí". */
  obligation(name: "Tiền cọc" | "Tiền phí"): Locator {
    return this.page.getByRole("region", { name });
  }

  recipient(): Locator {
    return this.page.getByRole("region", { name: "Chuyển cho" });
  }

  /** Reports a transfer on one obligation; the amount field starts at what is still owed. */
  async reportTransfer(name: "Tiền cọc" | "Tiền phí", reference: string, amount?: number): Promise<void> {
    const form = this.obligation(name).getByRole("form", { name: "Báo đã chuyển khoản" });
    if (amount !== undefined) await form.getByRole("spinbutton", { name: "Số tiền đã chuyển" }).fill(String(amount));
    await form.getByRole("textbox", { name: "Mã giao dịch" }).fill(reference);
    await form.getByRole("button", { name: "Báo đã chuyển" }).click();
  }

  submitButton(name: "Tiền cọc" | "Tiền phí"): Locator {
    return this.obligation(name).getByRole("button", { name: "Báo đã chuyển" });
  }

  /** One report in the obligation's history, found by its transaction reference. */
  report(name: "Tiền cọc" | "Tiền phí", reference: string): Locator {
    return this.obligation(name)
      .getByRole("list", { name: "Các lần báo chuyển khoản" })
      .getByRole("listitem")
      .filter({ hasText: reference });
  }

  notice(): Locator {
    return this.page.getByRole("main").getByRole("status").first();
  }
}

/**
 * The Host's answer to one transfer report, the same block on /payments and on the management page:
 * "Đã nhận tiền" opens a panel with the amount (the reported one filled in) and a confirmation; "Không thấy
 * tiền" opens one with a reason. Neither answer is a single tap: the API cannot undo a receipt.
 */
export class TransferConfirmation {
  constructor(private readonly item: Locator) {}

  /** Opens "Đã nhận tiền" without answering: the panel a layout or accessibility check looks at. */
  async openReceived(): Promise<void> {
    await this.item.getByRole("button", { name: /^Đã nhận tiền/ }).click();
  }

  async receivedAll(): Promise<void> {
    await this.openReceived();
    await this.item.getByRole("button", { name: "Xác nhận đã nhận" }).click();
  }

  async receivedOther(amount: number): Promise<void> {
    await this.openReceived();
    await this.item.getByRole("spinbutton", { name: "Số tiền đã nhận" }).fill(String(amount));
    await this.item.getByRole("button", { name: "Xác nhận đã nhận" }).click();
  }

  async notFound(reason: string, otherText?: string): Promise<void> {
    await this.item.getByRole("button", { name: /^Không thấy tiền/ }).click();
    await this.item.getByRole("radio", { name: reason, exact: true }).check();
    if (otherText !== undefined) await this.item.getByRole("textbox", { name: "Lý do gửi người chơi" }).fill(otherText);
    await this.item.getByRole("button", { name: "Xác nhận không thấy tiền" }).click();
  }
}

/** /payments: transfers waiting on the Host, and money the player still has to send. */
export class PaymentsPage {
  constructor(private readonly page: Page) {}

  async goto(): Promise<void> {
    await this.page.goto("/payments");
  }

  toConfirm(): Locator {
    return this.page.getByRole("region", { name: "Cần bạn xác nhận" });
  }

  toPay(): Locator {
    return this.page.getByRole("region", { name: "Bạn cần chuyển" });
  }

  /** A transfer report waiting on the Host, by the player's name. */
  pending(playerName: string): Locator {
    return this.toConfirm().getByRole("listitem").filter({ hasText: playerName });
  }

  confirmation(playerName: string): TransferConfirmation {
    return new TransferConfirmation(this.pending(playerName));
  }

  owed(matchTitle: string): Locator {
    return this.toPay().getByRole("listitem").filter({ hasText: matchTitle });
  }

  emptyState(): Locator {
    return this.page.getByTestId("payments-empty");
  }

  notice(): Locator {
    return this.page.getByRole("main").getByRole("status").first();
  }
}

/** /refunds: money a Host has to send back, and money a player is owed. */
export class RefundsPage {
  constructor(private readonly page: Page) {}

  async goto(): Promise<void> {
    await this.page.goto("/refunds");
  }

  toSend(): Locator {
    return this.page.getByRole("region", { name: "Bạn cần hoàn" });
  }

  toReceive(): Locator {
    return this.page.getByRole("region", { name: "Bạn được hoàn" });
  }

  /** The Host's refund to one player for one match. */
  outgoing(text: string): Locator {
    return this.toSend().getByRole("listitem").filter({ hasText: text });
  }

  incoming(matchTitle: string): Locator {
    return this.toReceive().getByRole("listitem").filter({ hasText: matchTitle });
  }

  async reportSent(text: string, reference: string): Promise<void> {
    const item = this.outgoing(text);
    await item.getByRole("button", { name: /^Báo đã hoàn/ }).click();
    await item.getByRole("textbox", { name: "Mã giao dịch" }).fill(reference);
    await item.getByRole("button", { name: "Xác nhận đã hoàn" }).click();
  }

  async confirmReceived(matchTitle: string): Promise<void> {
    const item = this.incoming(matchTitle);
    await item.getByRole("button", { name: /^Đã nhận được tiền/ }).click();
    await item.getByRole("button", { name: "Xác nhận đã nhận lại" }).click();
  }

  async dispute(matchTitle: string, reason: string): Promise<void> {
    const item = this.incoming(matchTitle);
    await item.getByRole("button", { name: /^Chưa nhận được/ }).click();
    await item.getByRole("radio", { name: reason, exact: true }).check();
    await item.getByRole("button", { name: "Báo chưa nhận được" }).click();
  }

  notice(): Locator {
    return this.page.getByRole("main").getByRole("status").first();
  }
}
