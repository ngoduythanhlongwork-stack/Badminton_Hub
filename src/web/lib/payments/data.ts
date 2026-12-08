import "server-only";
import { api } from "@/lib/api/client";
import { ApiError, unwrap } from "@/lib/api/errors";
import type { components } from "@/lib/api/schema";
import { isUuid } from "@/lib/ids";
import type { Ledger, Obligation } from "./payments";

/* Server reads for paid matches (plan F8), always as the signed-in account: the player who pays or the Host who receives. */

export type Refund = components["schemas"]["Refund"];
export type PayeeTransferReport = components["schemas"]["PayeeTransferReport"];

/** Deposit before the rest: the order the player pays in. */
const ORDER: Record<Obligation["purpose"], number> = { MATCH_DEPOSIT: 0, MATCH_PAYMENT: 1 };

/**
 * Everything on the books for one participation, for its player or its Host. Obligations are written
 * by the API's outbox a moment after joining, so a fresh participation may have none yet; null when
 * it is not the caller's (404) or not a participation at all.
 */
export async function getLedger(participationId: string): Promise<Ledger | null> {
  if (!isUuid(participationId)) return null;
  try {
    const ledger = unwrap(
      await (
        await api()
      ).GET("/api/v1/participations/{participationID}/payment-ledger", { params: { path: { participationID: participationId } } }),
    );
    return { ...ledger, obligations: [...ledger.obligations].sort((a, b) => ORDER[a.purpose] - ORDER[b.purpose]) };
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 403)) return null;
    throw error;
  }
}

/** Transfers players reported to the signed-in Host, waiting for an answer; one match's, or all. */
export async function getPendingReports(matchId?: string): Promise<PayeeTransferReport[]> {
  const query = matchId ? { status: "SUBMITTED" as const, matchId, limit: 100 } : { status: "SUBMITTED" as const, limit: 100 };
  return unwrap(await (await api()).GET("/api/v1/me/transfer-reports", { params: { query } })).items;
}

/** Refunds the signed-in account owes (as Host) or is owed (as player); `role` says which. */
export async function getMyRefunds(): Promise<Refund[]> {
  return unwrap(await (await api()).GET("/api/v1/me/refunds")).items;
}

/** Names and titles for a list of rows: one read per distinct id, in parallel; one that fails or is gone is left out. */
export async function readEach<T>(ids: string[], read: (id: string) => Promise<T | null>): Promise<Map<string, T>> {
  const unique = [...new Set(ids)];
  const found = await Promise.all(unique.map((id) => read(id).catch(() => null)));
  return new Map(unique.flatMap((id, index) => (found[index] ? [[id, found[index]] as [string, T]] : [])));
}
