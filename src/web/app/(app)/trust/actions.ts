"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { field, invalid, type FormState } from "@/lib/actions/form";
import type { ActionResult } from "@/lib/actions/result";
import { toActionError } from "@/lib/actions/result";
import { isUuid } from "@/lib/ids";
import { getReviewEligibility } from "@/lib/trust/data";
import { readReport } from "@/lib/trust/report";
import { readReview } from "@/lib/trust/review";
import { checkMessage, type Message } from "@/lib/trust/room";

/*
 * Commands about other people (plan F9): writing in a match room, reporting, blocking. Each check
 * runs again here before the API, which keeps the final word. Nothing is shown as done before the
 * API says so.
 */

const RELOAD = "Không gửi được yêu cầu. Tải lại trang rồi thử lại.";

function usableKey(key: string): boolean {
  return key.length > 0 && key.length <= 128;
}

/**
 * One room message. Called from the composer, not a form post: the message joins the conversation
 * only with what the API returns. A retry sends the same key, so the API replays instead of
 * posting twice.
 */
export async function sendRoomMessage(input: { matchId: string; body: string; key: string }): Promise<ActionResult<Message>> {
  const problem = checkMessage(input.body);
  if (problem) return { ok: false, code: "validation_failed", message: problem, fieldErrors: { body: problem } };
  if (!isUuid(input.matchId) || !usableKey(input.key)) return { ok: false, code: "validation_failed", message: RELOAD };
  try {
    const message = unwrap(
      await (
        await api()
      ).POST("/api/v1/matches/{matchID}/room/messages", {
        params: { path: { matchID: input.matchId }, header: { "Idempotency-Key": input.key } },
        body: { body: input.body.trim() },
      }),
    );
    return { ok: true, data: message };
  } catch (error) {
    return toActionError(error);
  }
}

/** A report to the Admins. The panel says it was sent; nothing about the outcome is promised. */
export async function reportAbuse(_previous: FormState, formData: FormData): Promise<FormState> {
  const { data, errors } = readReport(formData);
  if (!data) return errors.form ? { ok: false, code: "validation_failed", message: errors.form } : invalid(errors);
  try {
    unwrap(await (await api()).POST("/api/v1/moderation/reports", { body: data }));
    return { ok: true, data: null };
  } catch (error) {
    return toActionError(error);
  }
}

/** Blocks or unblocks the player whose profile this is, then back there with what was done. */
async function setBlock(formData: FormData, blocked: boolean): Promise<FormState> {
  const accountId = field(formData, "accountId");
  if (!isUuid(accountId)) return { ok: false, code: "validation_failed", message: RELOAD };
  try {
    const client = await api();
    const path = { params: { path: { accountID: accountId } } };
    unwrap(blocked ? await client.PUT("/api/v1/me/blocks/{accountID}", path) : await client.DELETE("/api/v1/me/blocks/{accountID}", path));
  } catch (error) {
    return toActionError(error);
  }
  // Recommendations and the settings list read blocks too.
  revalidatePath("/matches");
  revalidatePath("/settings");
  redirect(`/players/${accountId}?done=${blocked ? "blocked" : "unblocked"}&at=${Date.now().toString(36)}`);
}

export async function blockPlayer(_previous: FormState, formData: FormData): Promise<FormState> {
  return setBlock(formData, true);
}

export async function unblockPlayer(_previous: FormState, formData: FormData): Promise<FormState> {
  return setBlock(formData, false);
}

/**
 * Sends the review form: one review per player whose level was judged, each with its own key made
 * from the form's (`<key>:<player>`), so a retry replays the ones already stored instead of failing
 * on them. The players are re-read from the API, never trusted from the form.
 */
export async function submitReviews(_previous: FormState, formData: FormData): Promise<FormState> {
  const matchId = field(formData, "matchId");
  const key = field(formData, "key");
  if (!isUuid(matchId) || !usableKey(key) || key.length > 80) return { ok: false, code: "validation_failed", message: RELOAD };
  const eligibility = await getReviewEligibility(matchId);
  if (!eligibility?.reviewable)
    return { ok: false, code: "review_not_allowed", message: "Kèo này hiện không nhận đánh giá. Tải lại trang để xem lý do." };
  const open = eligibility.targets.filter((target) => !target.reviewed).map((target) => target.playerId);
  const { reviews, errors } = readReview(formData, open);
  if (reviews.length === 0) return invalid(errors);
  try {
    const client = await api();
    for (const review of reviews) {
      unwrap(
        await client.POST("/api/v1/matches/{matchID}/reviews", {
          params: { path: { matchID: matchId }, header: { "Idempotency-Key": `${key}:${review.targetPlayerId}` } },
          body: review,
        }),
      );
    }
  } catch (error) {
    revalidatePath(`/matches/${matchId}/review`);
    return toActionError(error);
  }
  revalidatePath(`/matches/${matchId}/review`);
  redirect(`/matches/${matchId}/review?done=sent&count=${reviews.length}&at=${Date.now().toString(36)}`);
}
