"use server";

import { revalidatePath } from "next/cache";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { field, invalid, type FormState } from "@/lib/actions/form";
import { toActionError } from "@/lib/actions/result";
import { isUuid } from "@/lib/ids";
import { track } from "@/lib/analytics/track";
import { cancelReason } from "@/lib/participations/join-state";

/*
 * Joining and cancelling (plan F6). Each submit carries the Idempotency-Key the panel made for that
 * intent, so a double click or a retry after a dropped connection replays instead of taking a second
 * place. The panel never assumes the outcome: success or failure, the match page re-renders from
 * the API, and that is what the player sees.
 */

const RELOAD = "Không gửi được yêu cầu. Tải lại trang rồi thử lại.";

function usableKey(key: string): boolean {
  return key.length > 0 && key.length <= 128;
}

function refresh(matchId: string) {
  revalidatePath(`/matches/${matchId}`);
  revalidatePath("/activity");
}

export async function joinMatch(_previous: FormState, formData: FormData): Promise<FormState> {
  const matchId = field(formData, "matchId");
  const key = field(formData, "key");
  if (!isUuid(matchId) || !usableKey(key)) return { ok: false, code: "validation_failed", message: RELOAD };
  // Funnel (F11): the tap, keyed by the join's own Idempotency-Key so a retry is one event. Whether the
  // player got in is recorded by the API from the outcome (JoinConfirmed), never from here.
  const started = track({ eventType: "JoinStarted", matchId, clientEventId: key });
  try {
    unwrap(
      await (
        await api()
      ).POST("/api/v1/matches/{matchID}/join", {
        params: { path: { matchID: matchId }, header: { "Idempotency-Key": key } },
      }),
    );
    refresh(matchId);
    return { ok: true, data: null };
  } catch (error) {
    // The match may have filled or closed meanwhile: re-render so the panel shows what is true now.
    refresh(matchId);
    const failure = toActionError(error);
    // The general copy says to wait a moment; this limit lasts a day (MA-BR12).
    if (!failure.ok && failure.code === "rate_limited") return { ...failure, message: "Bạn đã gửi 20 yêu cầu trong 24 giờ. Thử lại vào ngày mai." };
    return failure;
  } finally {
    await started;
  }
}

export async function cancelParticipation(_previous: FormState, formData: FormData): Promise<FormState> {
  const matchId = field(formData, "matchId");
  const participationId = field(formData, "participationId");
  const key = field(formData, "key");
  if (!isUuid(matchId) || !isUuid(participationId) || !usableKey(key)) return { ok: false, code: "validation_failed", message: RELOAD };
  const { reason, problem } = cancelReason(field(formData, "reason"), field(formData, "reasonText"));
  if (!reason) return invalid({ reason: problem ?? "Chọn một lý do." });
  try {
    unwrap(
      await (
        await api()
      ).POST("/api/v1/participations/{participationID}/cancel", {
        params: { path: { participationID: participationId }, header: { "Idempotency-Key": key } },
        body: { reason },
      }),
    );
    refresh(matchId);
    return { ok: true, data: null };
  } catch (error) {
    refresh(matchId);
    return toActionError(error);
  }
}
