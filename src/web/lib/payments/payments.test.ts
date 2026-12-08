import { describe, expect, it } from "vitest";
import {
  accountNumber,
  canReport,
  holdDeadline,
  lateWarning,
  leftOn,
  minutesLeft,
  nowInput,
  obligationState,
  parseAmount,
  payeeLine,
  readReceived,
  readRefundSent,
  readTransferReport,
  reportStatus,
  totals,
  type Obligation,
  type Receipt,
  type TransferReport,
} from "./payments";

const VN = "Asia/Ho_Chi_Minh";
const NOW = new Date("2026-12-08T12:00:00Z"); // 19:00 in Vietnam

function obligation(over: Partial<Obligation> = {}): Obligation {
  return {
    id: "ob-1",
    participationId: "p-1",
    matchId: "m-1",
    purpose: "MATCH_DEPOSIT",
    amountMinor: 30000,
    currency: "VND",
    status: "OPEN",
    dueAt: "2026-12-08T12:30:00Z",
    paymentInstruction: { recipient: "Ngân hàng Demo", instructions: "Ghi tên", version: 1 },
    policyVersion: "v",
    ...over,
  };
}

function report(over: Partial<TransferReport> = {}): TransferReport {
  return {
    id: "r-1",
    obligationId: "ob-1",
    amountMinor: 30000,
    claimedAt: "2026-12-08T11:55:00Z",
    reference: "FT1",
    evidenceRef: "",
    status: "SUBMITTED",
    resolutionReason: "",
    createdAt: "2026-12-08T11:56:00Z",
    ...over,
  };
}

function receipt(over: Partial<Receipt> = {}): Receipt {
  return {
    id: "rc-1",
    obligationId: "ob-1",
    transferReportId: "r-1",
    amountMinor: 30000,
    state: "RECORDED",
    revision: 1,
    recordedAt: "2026-12-08T12:01:00Z",
    ...over,
  };
}

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

describe("obligationState", () => {
  it("says nothing was sent until the player reports a transfer", () => {
    expect(obligationState(obligation(), [], [])).toEqual({ kind: "open" });
  });

  it("waits on the Host after a report, even when part of the money already arrived", () => {
    // The step in motion is the Host's answer; showing "còn 10.000" here would ask the player to pay twice.
    const state = obligationState(
      obligation({ status: "PARTIALLY_SATISFIED" }),
      [report({ id: "r-2", amountMinor: 10000 })],
      [receipt({ amountMinor: 20000 })],
    );
    expect(state).toEqual({ kind: "reported", reported: 10000 });
  });

  it("tells what arrived and what is left when the Host received less", () => {
    const state = obligationState(
      obligation({ status: "PARTIALLY_SATISFIED" }),
      [report({ status: "ACKNOWLEDGED" })],
      [receipt({ amountMinor: 20000 })],
    );
    expect(state).toEqual({ kind: "partial", received: 20000, left: 10000 });
  });

  it("is received only on the Host's word (SATISFIED), never on the player's report", () => {
    expect(obligationState(obligation({ status: "SATISFIED" }), [report({ status: "ACKNOWLEDGED" })], [receipt()])).toEqual({
      kind: "received",
      received: 30000,
    });
    expect(obligationState(obligation(), [report()], []).kind).toBe("reported");
  });

  it("passes on the Host's reason when the latest report was not found, so the player can check and report again", () => {
    const state = obligationState(obligation(), [report({ status: "NOT_FOUND", resolutionReason: "  Không thấy mã FT1  " })], []);
    expect(state).toEqual({ kind: "not_found", reason: "Không thấy mã FT1" });
    expect(canReport(state)).toBe(true);
  });

  it("does not offer the report form while a report waits or once everything arrived", () => {
    expect(canReport({ kind: "reported", reported: 1 })).toBe(false);
    expect(canReport({ kind: "received", received: 1 })).toBe(false);
    expect(canReport({ kind: "partial", received: 1, left: 1 })).toBe(true);
  });

  it("counts only this obligation's receipts", () => {
    expect(leftOn(obligation(), [receipt({ obligationId: "other" })])).toBe(30000);
  });
});

describe("reportStatus", () => {
  it("names what the Host actually received, which may differ from what the player reported", () => {
    expect(reportStatus(report({ status: "ACKNOWLEDGED" }), [receipt({ amountMinor: 20000 })], "VND")).toMatch(/^Host đã nhận 20\.000/);
  });

  it("keeps the three steps apart", () => {
    expect(reportStatus(report(), [], "VND")).toBe("Chờ Host xác nhận");
    expect(reportStatus(report({ status: "NOT_FOUND" }), [], "VND")).toBe("Host chưa thấy khoản này");
  });
});

describe("hold", () => {
  it("reads the server's deadline in the venue's clock", () => {
    expect(holdDeadline({ expiresAt: "2026-12-08T12:30:00Z" }, VN, NOW)).toBe("19:30, hôm nay");
  });

  it("rounds minutes up and stops at zero", () => {
    expect(minutesLeft("2026-12-08T12:00:30Z", NOW)).toBe(1);
    expect(minutesLeft("2026-12-08T11:59:00Z", NOW)).toBe(0);
  });
});

describe("readTransferReport", () => {
  it("builds the request in UTC from the venue's wall clock", () => {
    const { request, errors } = readTransferReport(form({ amount: "30.000", reference: " FT1 ", claimedAt: "2026-12-08T18:55" }), VN, NOW);
    expect(errors).toEqual({});
    expect(request).toEqual({ amountMinor: 30000, reference: "FT1", claimedAt: "2026-12-08T11:55:00.000Z" });
  });

  it("refuses a missing reference: the Host matches the transfer by it", () => {
    expect(readTransferReport(form({ amount: "30000", reference: "", claimedAt: nowInput(VN, NOW) }), VN, NOW).errors.reference).toMatch(
      /mã giao dịch/,
    );
  });

  it("refuses a time in the future and a zero amount", () => {
    const { errors } = readTransferReport(form({ amount: "0", reference: "FT", claimedAt: "2026-12-08T19:30" }), VN, NOW);
    expect(errors.amount).toBeDefined();
    expect(errors.claimedAt).toMatch(/chưa tới/);
  });
});

describe("parseAmount", () => {
  it("takes dots and spaces as thousands separators and nothing else", () => {
    expect(parseAmount("30.000")).toBe(30000);
    expect(parseAmount("30 000")).toBe(30000);
    expect(parseAmount("30,5")).toBeNull();
    expect(parseAmount("-1")).toBeNull();
  });
});

describe("readReceived and readRefundSent", () => {
  it("needs a positive amount received", () => {
    expect(readReceived(form({ amountReceived: "" })).errors.amountReceived).toBeDefined();
    expect(readReceived(form({ amountReceived: "20000" })).amount).toBe(20000);
  });

  it("sends the refund's own amount: the API refuses any other", () => {
    const { request } = readRefundSent(form({ reference: "FT-HOAN", sentAt: "2026-12-08T18:00" }), 30000, VN, NOW);
    expect(request).toEqual({ amountMinor: 30000, reference: "FT-HOAN", sentAt: "2026-12-08T11:00:00.000Z" });
  });
});

describe("totals and payeeLine", () => {
  const fee = obligation({ id: "ob-2", purpose: "MATCH_PAYMENT", amountMinor: 50000 });

  it("tells the Host what was reported apart from what they recorded", () => {
    const money = totals({ obligations: [obligation(), fee], transferReports: [report()], receipts: [] });
    expect(money).toMatchObject({ owed: true, received: 0, left: 80000, reported: 30000, notFound: false });
    expect(payeeLine(money, "VND")).toMatch(/^Đã báo chuyển 30\.000/);
  });

  it("says what arrived and what is left once the Host recorded it", () => {
    const money = totals({
      obligations: [obligation({ status: "SATISFIED" }), fee],
      transferReports: [report({ status: "ACKNOWLEDGED" })],
      receipts: [receipt()],
    });
    expect(payeeLine(money, "VND")).toMatch(/^Đã nhận 30\.000.*còn 50\.000.*trước giờ chơi/);
  });

  it("names the deposit still short, which is what keeps the place waiting, not the whole balance", () => {
    const money = totals({
      obligations: [obligation({ status: "PARTIALLY_SATISFIED" }), fee],
      transferReports: [report({ status: "ACKNOWLEDGED" })],
      receipts: [receipt({ amountMinor: 20000 })],
    });
    expect(money).toMatchObject({ left: 60000, depositLeft: 10000 });
    expect(payeeLine(money, "VND")).toMatch(/cọc còn thiếu 10\.000/);
  });

  it("does not count cancelled amounts as owed", () => {
    const money = totals({ obligations: [obligation({ status: "CANCELLED" })], transferReports: [], receipts: [] });
    expect(money.owed).toBe(false);
    expect(payeeLine(money, "VND")).toBeNull();
  });

  it("waits on the player again after a report the Host could not find", () => {
    const money = totals({ obligations: [obligation()], transferReports: [report({ status: "NOT_FOUND" })], receipts: [] });
    expect(money.notFound).toBe(true);
    expect(payeeLine(money, "VND")).toMatch(/báo lại/);
  });
});

describe("accountNumber", () => {
  it("finds the account in the Host's free text, with its spaces dropped", () => {
    expect(accountNumber("Ngân hàng Demo · 0000 1111 2222 · LE MINH KHANG")).toBe("000011112222");
  });

  it("offers nothing when there is no account-length number", () => {
    expect(accountNumber("Tiền mặt tại sân, gặp Khang")).toBeNull();
    expect(accountNumber("Phòng 12")).toBeNull();
  });
});

describe("lateWarning", () => {
  it("warns the Host that a deposit confirmed for a released place becomes a refund", () => {
    expect(lateWarning("EXPIRED", "MATCH_DEPOSIT", "Bảo")).toMatch(/cần hoàn/);
  });

  it("stays quiet while the place still counts", () => {
    expect(lateWarning("AWAITING_PAYMENT", "MATCH_DEPOSIT", "Bảo")).toBeUndefined();
    expect(lateWarning("JOINED", "MATCH_PAYMENT", "Bảo")).toBeUndefined();
    expect(lateWarning(undefined, "MATCH_PAYMENT", "Bảo")).toBeUndefined();
  });
});
