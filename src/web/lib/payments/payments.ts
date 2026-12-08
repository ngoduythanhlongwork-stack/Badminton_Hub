import type { components } from "@/lib/api/schema";
import { formatClock, formatMatchDay } from "@/lib/format/datetime";
import { AMOUNT_MAX, formatMoney, parseAmount } from "@/lib/format/money";
import { wallClock, zonedInstant } from "@/lib/matches/authoring";

/*
 * Money on a paid match (plan F8): the transfer is made outside Badminton Hub, so every step is a
 * claim one side makes and the other answers. The player says they sent it, the Host says they got
 * it (or how much, or that nothing arrived), and only the Host's word moves money onto the books.
 * These functions say where each step stands in plain words; nothing here merges them into one
 * "đã thanh toán". Pure: used in the browser before a submit and again in the Server Action.
 */

export type Obligation = components["schemas"]["Obligation"];
export type TransferReport = components["schemas"]["TransferReport"];
export type Receipt = components["schemas"]["Receipt"];
export type Ledger = components["schemas"]["Ledger"];
export type Hold = components["schemas"]["Hold"];

export const PURPOSE_LABEL: Record<Obligation["purpose"], "Tiền cọc" | "Tiền phí"> = {
  MATCH_DEPOSIT: "Tiền cọc",
  MATCH_PAYMENT: "Tiền phí",
};

export { parseAmount };
export const REFERENCE_MAX = 100;
/** The API refuses a transfer time more than five minutes ahead (clock drift). */
const FUTURE_SLACK_MS = 5 * 60_000;
/** A transfer reported for a match is recent; older than this is a typo. */
const PAST_LIMIT_MS = 30 * 86_400_000;

/* ------------------------------------------------------------------ what is owed */

/** What the Host has recorded receiving against one obligation. */
export function receivedOn(obligation: Pick<Obligation, "id">, receipts: Receipt[]): number {
  return receipts.filter((receipt) => receipt.obligationId === obligation.id).reduce((sum, receipt) => sum + receipt.amountMinor, 0);
}

export function leftOn(obligation: Pick<Obligation, "id" | "amountMinor">, receipts: Receipt[]): number {
  return Math.max(0, obligation.amountMinor - receivedOn(obligation, receipts));
}

export type ObligationState =
  | { kind: "received"; received: number }
  | { kind: "reported"; reported: number }
  | { kind: "partial"; received: number; left: number }
  | { kind: "not_found"; reason: string }
  | { kind: "open" }
  | { kind: "cancelled" };

/**
 * Where one amount stands for the player. A report waiting on the Host comes before what was
 * received, because it is the step in motion; a report the Host could not find comes before "not
 * sent", because the player believes they sent it and needs to know what to do.
 */
export function obligationState(obligation: Obligation, reports: TransferReport[], receipts: Receipt[]): ObligationState {
  if (obligation.status === "CANCELLED") return { kind: "cancelled" };
  const received = receivedOn(obligation, receipts);
  if (obligation.status === "SATISFIED") return { kind: "received", received };
  const own = reports.filter((report) => report.obligationId === obligation.id);
  const waiting = own.filter((report) => report.status === "SUBMITTED");
  if (waiting.length > 0) return { kind: "reported", reported: waiting.reduce((sum, report) => sum + report.amountMinor, 0) };
  if (received > 0) return { kind: "partial", received, left: Math.max(0, obligation.amountMinor - received) };
  const latest = [...own].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  if (latest?.status === "NOT_FOUND") return { kind: "not_found", reason: latest.resolutionReason.trim() };
  return { kind: "open" };
}

/** Whether the player should be offered the report form for this amount. */
export function canReport(state: ObligationState): boolean {
  return state.kind === "open" || state.kind === "partial" || state.kind === "not_found";
}

/** A report in the player's history, from the Host's answer. */
export function reportStatus(report: TransferReport, receipts: Receipt[], currency: string): string {
  switch (report.status) {
    case "SUBMITTED":
      return "Chờ Host xác nhận";
    case "ACKNOWLEDGED": {
      const got = receipts
        .filter((receipt) => receipt.transferReportId === report.id)
        .reduce((sum, receipt) => sum + receipt.amountMinor, 0);
      return `Host đã nhận ${formatMoney(got || report.amountMinor, currency)}`;
    }
    case "NOT_FOUND":
      return "Host chưa thấy khoản này";
    case "DISPUTED":
      return "Đang đối chiếu";
  }
}

export type Totals = {
  /** Something is (or was) owed: the participation has amounts that were not cancelled. */
  owed: boolean;
  received: number;
  /** Still owed, after what the Host recorded receiving. */
  left: number;
  /** Reported by the player and waiting on the Host. */
  reported: number;
  /** The latest report was not found and nothing new waits: the player has to check and report again. */
  notFound: boolean;
  /** Still owed on the deposit: what keeps a held place waiting, said apart from the rest (critique F8). */
  depositLeft: number;
};

/** One participation's money in four numbers. Cancelled amounts (the player left, the match was cancelled) count for nothing. */
export function totals(ledger: Pick<Ledger, "obligations" | "transferReports" | "receipts">): Totals {
  const live = ledger.obligations.filter((obligation) => obligation.status !== "CANCELLED");
  const ids = new Set(live.map((obligation) => obligation.id));
  const reports = ledger.transferReports.filter((report) => ids.has(report.obligationId));
  const reported = reports.filter((report) => report.status === "SUBMITTED").reduce((sum, report) => sum + report.amountMinor, 0);
  const latest = [...reports].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  return {
    owed: live.length > 0,
    received: ledger.receipts.filter((receipt) => ids.has(receipt.obligationId)).reduce((sum, receipt) => sum + receipt.amountMinor, 0),
    left: live.reduce((sum, obligation) => sum + leftOn(obligation, ledger.receipts), 0),
    reported,
    notFound: reported === 0 && latest?.status === "NOT_FOUND",
    depositLeft: live
      .filter((obligation) => obligation.purpose === "MATCH_DEPOSIT")
      .reduce((sum, obligation) => sum + leftOn(obligation, ledger.receipts), 0),
  };
}

/**
 * The Host's one line about a player's money in "Quản lý kèo": what the player reported, what the Host
 * recorded, what is left. Reported and received stay separate words; null for a free match.
 */
export function payeeLine(money: Totals, currency: string): string | null {
  if (!money.owed) return null;
  const amount = (minor: number) => formatMoney(minor, currency);
  if (money.reported > 0) {
    return money.received > 0
      ? `Đã nhận ${amount(money.received)} · báo chuyển thêm ${amount(money.reported)}, chờ bạn xác nhận`
      : `Đã báo chuyển ${amount(money.reported)}, chờ bạn xác nhận`;
  }
  if (money.received > 0) {
    if (money.left === 0) return `Đã nhận đủ ${amount(money.received)}`;
    // A deposit short of its amount still keeps the place waiting: say that, not the whole balance.
    return money.depositLeft > 0
      ? `Đã nhận ${amount(money.received)} · cọc còn thiếu ${amount(money.depositLeft)}`
      : `Đã nhận ${amount(money.received)} · còn ${amount(money.left)} trước giờ chơi`;
  }
  if (money.notFound) return "Bạn chưa thấy khoản đã báo · chờ người chơi báo lại";
  return "Chưa chuyển";
}

/**
 * The account number in the Host's free-text recipient ("Ngân hàng Demo · 0000 1111 2222 · LE MINH
 * KHANG"): the longest run of digits, spaces, dots or dashes between them allowed; null below six
 * digits, so a phone-less name or a short code is never offered as an account.
 */
export function accountNumber(recipient: string): string | null {
  const runs = recipient.match(/\d[\d\s.-]{4,}\d/g) ?? [];
  const best = runs.map((run) => run.replace(/\D/g, "")).sort((a, b) => b.length - a.length)[0];
  return best && best.length >= 6 ? best : null;
}

/** A participation whose place counts: money reported for it still goes to the match. */
const LIVE_PLACE = new Set(["AWAITING_PAYMENT", "JOINED", "CHECKED_IN"]);

/**
 * What the Host must know before confirming money for someone whose place is gone (expired, left,
 * removed, match cancelled): a confirmed deposit then becomes a refund the API writes; anything else
 * is money the match no longer uses. Undefined while the place still counts or its status is unknown.
 */
export function lateWarning(status: string | undefined, purpose: Obligation["purpose"], name: string): string | undefined {
  if (!status || LIVE_PLACE.has(status)) return undefined;
  return purpose === "MATCH_DEPOSIT"
    ? `${name} không còn giữ chỗ trong kèo. Nếu bạn xác nhận đã nhận khoản cọc này, nó thành tiền bạn cần hoàn ở trang Hoàn tiền.`
    : `${name} không còn trong kèo. Nếu bạn đã nhận khoản này, hãy chuyển lại trực tiếp cho người chơi.`;
}

/* ------------------------------------------------------------------ the hold */

/** "19:42, hôm nay": an instant in the venue's clock, to follow "đến" or "trước" in a sentence. */
export function atTime(instant: string, timeZone: string, now: Date): string {
  const day = formatMatchDay(instant, timeZone, now);
  return `${formatClock(instant, timeZone)}, ${day.charAt(0).toLowerCase()}${day.slice(1)}`;
}

/** "Giữ chỗ đến 19:42, hôm nay": the server's deadline; the client never extends it. */
export function holdDeadline(hold: Pick<Hold, "expiresAt">, timeZone: string, now: Date): string {
  return atTime(hold.expiresAt, timeZone, now);
}

/** Whole minutes left on a hold, rounded up so "còn 1 phút" lasts until the deadline; 0 once passed. */
export function minutesLeft(expiresAt: string, now: Date): number {
  return Math.max(0, Math.ceil((new Date(expiresAt).getTime() - now.getTime()) / 60_000));
}

/* ------------------------------------------------------------------ forms */

function text(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function amountProblem(amount: number | null, what: string): string | null {
  if (amount === null || amount <= 0) return `Nhập ${what} bằng số đồng, ví dụ 30000.`;
  if (amount > AMOUNT_MAX) return `Số tiền tối đa ${formatMoney(AMOUNT_MAX, "VND")}.`;
  return null;
}

/** "2026-12-08T19:05" from a datetime-local field, as an instant in the venue's zone. */
function readMoment(raw: string, timeZone: string): Date | null {
  const [date, time] = raw.split("T");
  return date && time ? zonedInstant(date, time.slice(0, 5), timeZone) : null;
}

function momentProblem(at: Date | null, now: Date, what: string): string | null {
  if (!at) return `Chọn ngày giờ ${what}.`;
  if (at.getTime() > now.getTime() + FUTURE_SLACK_MS) return `Giờ ${what} chưa tới.`;
  if (at.getTime() < now.getTime() - PAST_LIMIT_MS) return `Giờ ${what} đã quá 30 ngày. Kiểm tra lại ngày.`;
  return null;
}

/** The datetime-local value for "now" in the venue's clock: where the transfer-time field starts. */
export function nowInput(timeZone: string, now: Date): string {
  const wall = wallClock(now, timeZone);
  return `${wall.date}T${wall.time}`;
}

function referenceProblem(reference: string): string | null {
  if (!reference) return "Nhập mã giao dịch: mã trên biên lai ngân hàng hoặc nội dung bạn ghi khi chuyển.";
  if (reference.length > REFERENCE_MAX) return `Mã giao dịch tối đa ${REFERENCE_MAX} ký tự.`;
  return null;
}

export type TransferReportRequest = components["schemas"]["TransferReportRequest"];

/** The player's "Báo đã chuyển": how much, the bank's reference, and when, in the venue's clock. */
export function readTransferReport(
  form: FormData,
  timeZone: string,
  now: Date,
): { request: TransferReportRequest | null; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  const amount = parseAmount(text(form, "amount"));
  const reference = text(form, "reference");
  const claimedAt = readMoment(text(form, "claimedAt"), timeZone);
  const amountError = amountProblem(amount, "số tiền đã chuyển");
  if (amountError) errors.amount = amountError;
  const referenceError = referenceProblem(reference);
  if (referenceError) errors.reference = referenceError;
  const momentError = momentProblem(claimedAt, now, "chuyển");
  if (momentError) errors.claimedAt = momentError;
  if (Object.keys(errors).length > 0 || amount === null || !claimedAt) return { request: null, errors };
  return { request: { amountMinor: amount, reference, claimedAt: claimedAt.toISOString() }, errors };
}

/** The Host's "Nhận số khác": what actually arrived. */
export function readReceived(form: FormData): { amount: number | null; errors: Record<string, string> } {
  const amount = parseAmount(text(form, "amountReceived"));
  const problem = amountProblem(amount, "số tiền đã nhận");
  return problem ? { amount: null, errors: { amountReceived: problem } } : { amount, errors: {} };
}

export type RefundSentRequest = components["schemas"]["RefundSentRequest"];

/** The Host's "Báo đã hoàn": the amount is the refund's own (the API takes no other), plus the reference and time. */
export function readRefundSent(
  form: FormData,
  amountMinor: number,
  timeZone: string,
  now: Date,
): { request: RefundSentRequest | null; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  const reference = text(form, "reference");
  const sentAt = readMoment(text(form, "sentAt"), timeZone);
  const referenceError = referenceProblem(reference);
  if (referenceError) errors.reference = referenceError;
  const momentError = momentProblem(sentAt, now, "hoàn");
  if (momentError) errors.sentAt = momentError;
  if (Object.keys(errors).length > 0 || !sentAt) return { request: null, errors };
  return { request: { amountMinor, reference, sentAt: sentAt.toISOString() }, errors };
}

/* ------------------------------------------------------------------ reasons */

/** Why the Host could not find a transfer; the player reads it. */
export const NOT_FOUND_REASONS = ["Chưa thấy tiền vào tài khoản", "Số tiền hoặc mã giao dịch không khớp"] as const;
/** Why a player says a refund did not arrive; the Host reads it. */
export const DISPUTE_REASONS = ["Chưa thấy tiền vào tài khoản", "Số tiền nhận được không đủ"] as const;
