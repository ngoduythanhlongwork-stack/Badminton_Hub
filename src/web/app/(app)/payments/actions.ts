"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { field, invalid, type FormState } from "@/lib/actions/form";
import { toActionError } from "@/lib/actions/result";
import { isUuid } from "@/lib/ids";
import { pickReason } from "@/lib/matches/authoring";
import { getMatch } from "@/lib/matches/data";
import { getLedger, getMyRefunds } from "@/lib/payments/data";
import { DISPUTE_REASONS, NOT_FOUND_REASONS, readReceived, readRefundSent, readTransferReport } from "@/lib/payments/payments";

/*
 * Money commands (plan F8). Each one is a claim the API records and the other side answers; none of
 * them is shown as done before the API says so. Every command carries the key its form made for that
 * intent, so a double click or a retry replays the same report instead of filing two. After each one
 * the page it came from is read again from the API and says what happened at its top.
 */

const RELOAD = "Không gửi được yêu cầu. Tải lại trang rồi thử lại.";
const VIETNAM = "Asia/Ho_Chi_Minh";

function usableKey(key: string): boolean {
  return key.length > 0 && key.length <= 128;
}

/** `at` makes each command's notice a new one, so it takes focus again after two alike in a row. */
function stamp(): string {
  return Date.now().toString(36);
}

function refreshMoney(matchId?: string, participationId?: string) {
  if (matchId) revalidatePath(`/matches/${matchId}`, "layout");
  if (participationId) revalidatePath(`/participations/${participationId}/payment`);
  revalidatePath("/payments");
  revalidatePath("/refunds");
  revalidatePath("/activity");
}

/** The player says they sent money for one obligation: how much, the bank's reference, and when. */
export async function reportTransfer(_previous: FormState, formData: FormData): Promise<FormState> {
  const participationId = field(formData, "participationId");
  const obligationId = field(formData, "obligationId");
  const key = field(formData, "key");
  if (!isUuid(participationId) || !isUuid(obligationId) || !usableKey(key))
    return { ok: false, code: "validation_failed", message: RELOAD };
  const obligation = (await getLedger(participationId))?.obligations.find((item) => item.id === obligationId);
  if (!obligation) return { ok: false, code: "not_found", message: RELOAD };
  const match = await getMatch(obligation.matchId);
  const { request, errors } = readTransferReport(formData, match?.venue.timeZone ?? VIETNAM, new Date());
  if (!request) return invalid(errors);
  try {
    unwrap(
      await (
        await api()
      ).POST("/api/v1/payment-obligations/{obligationID}/transfer-reports", {
        params: { path: { obligationID: obligationId }, header: { "Idempotency-Key": key } },
        body: request,
      }),
    );
  } catch (error) {
    refreshMoney(obligation.matchId, participationId);
    return toActionError(error);
  }
  refreshMoney(obligation.matchId, participationId);
  redirect(`/participations/${participationId}/payment?done=reported&at=${stamp()}`);
}

/** Where a Host's answer to a transfer goes back to: the match's management page, or /payments. */
function backTo(formData: FormData, done: string, extra: Record<string, string>): string {
  const matchId = field(formData, "matchId");
  const manage = field(formData, "back") === "manage" && isUuid(matchId);
  // The management page names the player by their participation; /payments by their account.
  const who = field(formData, manage ? "participationId" : "payerId");
  const query = new URLSearchParams({ done, who, ...extra, at: stamp() });
  return manage ? `/matches/${matchId}/manage?${query.toString()}` : `/payments?${query.toString()}`;
}

/** The Host records what arrived for one report: the whole amount, or what they actually see. */
export async function acknowledgeTransfer(_previous: FormState, formData: FormData): Promise<FormState> {
  const reportId = field(formData, "reportId");
  const key = field(formData, "key");
  if (!isUuid(reportId) || !usableKey(key)) return { ok: false, code: "validation_failed", message: RELOAD };
  const { amount, errors } = readReceived(formData);
  if (amount === null) return invalid(errors);
  try {
    unwrap(
      await (
        await api()
      ).POST("/api/v1/transfer-reports/{reportID}/acknowledge", {
        params: { path: { reportID: reportId }, header: { "Idempotency-Key": key } },
        body: { amountReceivedMinor: amount },
      }),
    );
  } catch (error) {
    refreshMoney(field(formData, "matchId"), field(formData, "participationId"));
    return toActionError(error);
  }
  refreshMoney(field(formData, "matchId"), field(formData, "participationId"));
  redirect(backTo(formData, "received", { amount: String(amount) }));
}

/** The Host found nothing for a report; the player reads the reason and may report again. */
export async function markTransferNotFound(_previous: FormState, formData: FormData): Promise<FormState> {
  const reportId = field(formData, "reportId");
  const key = field(formData, "key");
  if (!isUuid(reportId) || !usableKey(key)) return { ok: false, code: "validation_failed", message: RELOAD };
  const { reason, problem } = pickReason(NOT_FOUND_REASONS, field(formData, "reason"), field(formData, "reasonText"));
  if (!reason) return invalid({ reason: problem ?? "Chọn một lý do." });
  try {
    unwrap(
      await (
        await api()
      ).POST("/api/v1/transfer-reports/{reportID}/not-found", {
        params: { path: { reportID: reportId }, header: { "Idempotency-Key": key } },
        body: { reason },
      }),
    );
  } catch (error) {
    refreshMoney(field(formData, "matchId"), field(formData, "participationId"));
    return toActionError(error);
  }
  refreshMoney(field(formData, "matchId"), field(formData, "participationId"));
  redirect(backTo(formData, "notfound", {}));
}

/** The Host says they sent a refund back: always its full amount (the API takes no other), with the reference and time. */
export async function reportRefundSent(_previous: FormState, formData: FormData): Promise<FormState> {
  const refundId = field(formData, "refundId");
  const key = field(formData, "key");
  if (!isUuid(refundId) || !usableKey(key)) return { ok: false, code: "validation_failed", message: RELOAD };
  const refund = (await getMyRefunds()).find((item) => item.id === refundId && item.role === "PAYEE");
  if (!refund) return { ok: false, code: "not_found", message: RELOAD };
  const match = await getMatch(refund.matchId);
  const { request, errors } = readRefundSent(formData, refund.amountMinor, match?.venue.timeZone ?? VIETNAM, new Date());
  if (!request) return invalid(errors);
  try {
    unwrap(
      await (
        await api()
      ).POST("/api/v1/refunds/{refundID}/report-sent", {
        params: { path: { refundID: refundId }, header: { "Idempotency-Key": key } },
        body: request,
      }),
    );
  } catch (error) {
    refreshMoney(refund.matchId);
    return toActionError(error);
  }
  refreshMoney(refund.matchId);
  redirect(`/refunds?done=sent&at=${stamp()}`);
}

/** The player confirms the refund reached them. */
export async function confirmRefund(_previous: FormState, formData: FormData): Promise<FormState> {
  const refundId = field(formData, "refundId");
  const key = field(formData, "key");
  if (!isUuid(refundId) || !usableKey(key)) return { ok: false, code: "validation_failed", message: RELOAD };
  try {
    unwrap(
      await (
        await api()
      ).POST("/api/v1/refunds/{refundID}/confirm", { params: { path: { refundID: refundId }, header: { "Idempotency-Key": key } } }),
    );
  } catch (error) {
    refreshMoney();
    return toActionError(error);
  }
  refreshMoney();
  redirect(`/refunds?done=confirmed&at=${stamp()}`);
}

/** The player says the refund did not arrive; the Host reads why. */
export async function disputeRefund(_previous: FormState, formData: FormData): Promise<FormState> {
  const refundId = field(formData, "refundId");
  const key = field(formData, "key");
  if (!isUuid(refundId) || !usableKey(key)) return { ok: false, code: "validation_failed", message: RELOAD };
  const { reason, problem } = pickReason(DISPUTE_REASONS, field(formData, "reason"), field(formData, "reasonText"));
  if (!reason) return invalid({ reason: problem ?? "Chọn một lý do." });
  try {
    unwrap(
      await (
        await api()
      ).POST("/api/v1/refunds/{refundID}/dispute", {
        params: { path: { refundID: refundId }, header: { "Idempotency-Key": key } },
        body: { reason },
      }),
    );
  } catch (error) {
    refreshMoney();
    return toActionError(error);
  }
  refreshMoney();
  redirect(`/refunds?done=disputed&at=${stamp()}`);
}
