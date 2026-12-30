"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { field, invalid, type FormState } from "@/lib/actions/form";
import { toActionError } from "@/lib/actions/result";
import { isUuid } from "@/lib/ids";
import {
  CANCEL_MATCH_REASONS,
  DRAFT_CANCEL_REASON,
  pickReason,
  readDraft,
  readPublishedUpdate,
  REJECT_REASONS,
  REMOVE_REASONS,
} from "@/lib/matches/authoring";
import { getOwnMatch } from "@/lib/matches/hosting";
import { getVenue } from "@/lib/venues/data";

/*
 * The Host's commands (plan F7). Every check runs again here before the API, which has the final word.
 * Commands the API makes idempotent (decisions, cancelling, changing a published match) carry the key
 * the form made for that intent, so a double click or a retry replays instead of acting twice. Nothing
 * is shown as done before the API says so: the pages re-render from the API after each command.
 */

const RELOAD = "Không gửi được yêu cầu. Tải lại trang rồi thử lại.";

function usableKey(key: string): boolean {
  return key.length > 0 && key.length <= 128;
}

/**
 * Back to the management page with what was done (and to whom, so the notice can name the player).
 * `at` makes each command's notice a new one, so it
 * takes focus again even when two commands in a row have the same result (two approvals).
 */
function doneUrl(matchId: string, done: string, participationId?: string): string {
  const who = participationId ? `&who=${participationId}` : "";
  return `/matches/${matchId}/manage?done=${done}${who}&at=${Date.now().toString(36)}`;
}

function refresh(matchId: string) {
  revalidatePath(`/matches/${matchId}`, "layout");
  revalidatePath("/matches");
  revalidatePath("/activity");
}

/** Saves a new draft and opens its management page, where the Host reviews it before publishing. */
export async function createDraft(_previous: FormState, formData: FormData): Promise<FormState> {
  const venue = await getVenue(field(formData, "venueId"));
  if (!venue) return invalid({ venueId: "Sân này không còn trên Badminton Hub. Chọn sân khác." });
  const { request, errors } = readDraft(formData, venue.timeZone, new Date());
  if (!request) return invalid(errors);
  let matchId: string;
  try {
    matchId = unwrap(await (await api()).POST("/api/v1/matches", { body: request })).id;
  } catch (error) {
    return toActionError(error);
  }
  revalidatePath("/activity");
  redirect(doneUrl(matchId, "saved"));
}

/** Rewrites a draft (PUT): every field, as on the first save. */
export async function updateDraft(_previous: FormState, formData: FormData): Promise<FormState> {
  const matchId = field(formData, "matchId");
  const match = await getOwnMatch(matchId);
  if (!match || match.status !== "DRAFT") return { ok: false, code: "conflict", message: "Kèo này không còn là nháp. Tải lại trang." };
  const venue = await getVenue(field(formData, "venueId"));
  if (!venue) return invalid({ venueId: "Sân này không còn trên Badminton Hub. Chọn sân khác." });
  const { request, errors } = readDraft(formData, venue.timeZone, new Date());
  if (!request) return invalid(errors);
  try {
    unwrap(await (await api()).PUT("/api/v1/matches/{matchID}", { params: { path: { matchID: matchId } }, body: request }));
  } catch (error) {
    return toActionError(error);
  }
  refresh(matchId);
  redirect(doneUrl(matchId, "saved"));
}

/** A published match: description, capacity and contact only (PATCH), never below the places taken. */
export async function updatePublished(_previous: FormState, formData: FormData): Promise<FormState> {
  const matchId = field(formData, "matchId");
  const key = field(formData, "key");
  const match = await getOwnMatch(matchId);
  if (!match || !usableKey(key)) return { ok: false, code: "validation_failed", message: RELOAD };
  const { update, errors } = readPublishedUpdate(formData, match.occupied);
  if (!update) return invalid(errors);
  try {
    unwrap(
      await (
        await api()
      ).PATCH("/api/v1/matches/{matchID}", {
        params: { path: { matchID: matchId }, header: { "Idempotency-Key": key } },
        body: update,
      }),
    );
  } catch (error) {
    refresh(matchId);
    return toActionError(error);
  }
  refresh(matchId);
  redirect(doneUrl(matchId, "update"));
}

export async function publishMatch(_previous: FormState, formData: FormData): Promise<FormState> {
  const matchId = field(formData, "matchId");
  if (!isUuid(matchId)) return { ok: false, code: "validation_failed", message: RELOAD };
  try {
    unwrap(await (await api()).POST("/api/v1/matches/{matchID}/publish", { params: { path: { matchID: matchId } } }));
  } catch (error) {
    refresh(matchId);
    return toActionError(error);
  }
  refresh(matchId);
  redirect(doneUrl(matchId, "publish"));
}

const DECISIONS = {
  approve: null,
  reject: REJECT_REASONS,
  remove: REMOVE_REASONS,
} as const;

/** Approves, rejects or removes one participant; the last two send the reason the player will read. */
export async function decideParticipant(_previous: FormState, formData: FormData): Promise<FormState> {
  const matchId = field(formData, "matchId");
  const participationId = field(formData, "participationId");
  const key = field(formData, "key");
  const decision = field(formData, "decision");
  if (!isUuid(matchId) || !isUuid(participationId) || !usableKey(key) || !Object.hasOwn(DECISIONS, decision)) {
    return { ok: false, code: "validation_failed", message: RELOAD };
  }
  const path = { matchID: matchId, participationID: participationId };
  const header = { "Idempotency-Key": key };
  try {
    const client = await api();
    if (decision === "approve") {
      unwrap(await client.POST("/api/v1/matches/{matchID}/participants/{participationID}/approve", { params: { path, header } }));
    } else {
      const presets = DECISIONS[decision as "reject" | "remove"];
      const { reason, problem } = pickReason(presets, field(formData, "reason"), field(formData, "reasonText"));
      if (!reason) return invalid({ reason: problem ?? "Chọn một lý do." });
      const route =
        decision === "reject"
          ? ("/api/v1/matches/{matchID}/participants/{participationID}/reject" as const)
          : ("/api/v1/matches/{matchID}/participants/{participationID}/remove" as const);
      unwrap(await client.POST(route, { params: { path, header }, body: { reason } }));
    }
  } catch (error) {
    refresh(matchId);
    return toActionError(error);
  }
  refresh(matchId);
  // The row moves to another group; the page says what happened, where focus can find it.
  redirect(doneUrl(matchId, decision, participationId));
}

/** Cancels the match (or drops a draft). Players holding a place are told by the API's notifications. */
export async function cancelHostedMatch(_previous: FormState, formData: FormData): Promise<FormState> {
  const matchId = field(formData, "matchId");
  const key = field(formData, "key");
  const match = await getOwnMatch(matchId);
  if (!match || !usableKey(key)) return { ok: false, code: "validation_failed", message: RELOAD };
  let reason: string = DRAFT_CANCEL_REASON;
  if (match.status !== "DRAFT") {
    const picked = pickReason(CANCEL_MATCH_REASONS, field(formData, "reason"), field(formData, "reasonText"));
    if (!picked.reason) return invalid({ reason: picked.problem ?? "Chọn một lý do." });
    reason = picked.reason;
  }
  try {
    unwrap(
      await (
        await api()
      ).POST("/api/v1/matches/{matchID}/cancel", {
        params: { path: { matchID: matchId }, header: { "Idempotency-Key": key } },
        body: { reason },
      }),
    );
  } catch (error) {
    refresh(matchId);
    return toActionError(error);
  }
  refresh(matchId);
  redirect(doneUrl(matchId, match.status === "DRAFT" ? "drop" : "cancel"));
}

const ATTENDANCE = { present: "CHECKED_IN", absent: "NO_SHOW" } as const;

/** "Vắng" gives the seat back, so changing it to "Có mặt" can be refused. The shared copy speaks to a player. */
const ATTENDANCE_REFUSED: Record<string, string> = {
  match_full: "Chỗ của người này đã có người khác nhận, nên không ghi có mặt được.",
  schedule_conflict: "Người này đã nhận kèo khác trùng giờ, nên không ghi có mặt được.",
};

/**
 * Marks a player present or absent (plan F9). The API keeps the window (30 minutes before the start
 * to 24 hours after the end) and lets the Host change an answer inside it; each change is its own
 * intent with its own key. Presence counts towards the player's reliability and "Đã chơi".
 */
export async function recordAttendance(_previous: FormState, formData: FormData): Promise<FormState> {
  const matchId = field(formData, "matchId");
  const participationId = field(formData, "participationId");
  const key = field(formData, "key");
  const answer = field(formData, "attendance");
  if (!isUuid(matchId) || !isUuid(participationId) || !usableKey(key) || !Object.hasOwn(ATTENDANCE, answer)) {
    return { ok: false, code: "validation_failed", message: RELOAD };
  }
  try {
    unwrap(
      await (
        await api()
      ).POST("/api/v1/matches/{matchID}/participants/{participationID}/attendance", {
        params: { path: { matchID: matchId, participationID: participationId }, header: { "Idempotency-Key": key } },
        body: { status: ATTENDANCE[answer as keyof typeof ATTENDANCE] },
      }),
    );
  } catch (error) {
    refresh(matchId);
    const failure = toActionError(error);
    return failure.ok ? failure : { ...failure, message: ATTENDANCE_REFUSED[failure.code] ?? failure.message };
  }
  // No redirect: the Host works down the list at the court, and a jump to a notice at the top would
  // lose their place (critique F3). The row re-renders with the API's answer and says it in place.
  refresh(matchId);
  return { ok: true, data: null };
}
