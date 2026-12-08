"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { field, invalid, type FormState } from "@/lib/actions/form";
import { toActionError } from "@/lib/actions/result";
import { isStateChoice, missingForPublish, publishProblem, readRationale, readVenueDraft, DECISION_MAX } from "@/lib/admin/commands";
import { getAdminVenue } from "@/lib/admin/data";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { isUuid } from "@/lib/ids";
import { REVIEW_TAGS, SKILL_FEEDBACK, type ReviewTag, type SkillFeedback } from "@/lib/trust/review";

/*
 * The Admin console's commands (plan F10). Each runs its checks again before the API, which checks the
 * permission and has the final word. A command returns to its page with `done` naming what happened
 * (`at` makes every notice a new one, so it takes focus again); the page re-reads from the API, so
 * nothing shows as done before the API says so.
 */

const RELOAD = "Không gửi được yêu cầu. Tải lại trang rồi thử lại.";

function at(): string {
  return Date.now().toString(36);
}

function usableKey(key: string): boolean {
  return key.length > 0 && key.length <= 128;
}

function refreshAdmin() {
  revalidatePath("/admin", "layout");
}

/* Organizers and accounts. */

export async function reviewApplication(_previous: FormState, formData: FormData): Promise<FormState> {
  const accountId = field(formData, "accountId");
  const applicationId = field(formData, "applicationId");
  const decision = field(formData, "decision");
  if (!isUuid(accountId) || !isUuid(applicationId) || (decision !== "APPROVED" && decision !== "REJECTED")) {
    return { ok: false, code: "validation_failed", message: RELOAD };
  }
  const rationale = readRationale(field(formData, "rationale"));
  if (rationale.problem) return invalid({ rationale: rationale.problem });
  try {
    unwrap(
      await (
        await api()
      ).POST("/api/v1/admin/organizer-applications/{applicationID}/review", {
        params: { path: { applicationID: applicationId } },
        body: { decision, rationale: rationale.value },
      }),
    );
  } catch (error) {
    refreshAdmin();
    return toActionError(error);
  }
  refreshAdmin();
  redirect(`/admin/accounts/${accountId}?done=${decision === "APPROVED" ? "approved" : "rejected"}&at=${at()}`);
}

export async function revokeOrganizer(_previous: FormState, formData: FormData): Promise<FormState> {
  const accountId = field(formData, "accountId");
  if (!isUuid(accountId)) return { ok: false, code: "validation_failed", message: RELOAD };
  const rationale = readRationale(field(formData, "rationale"));
  if (rationale.problem) return invalid({ rationale: rationale.problem });
  try {
    unwrap(
      await (
        await api()
      ).POST("/api/v1/admin/organizers/{accountID}/revoke", {
        params: { path: { accountID: accountId } },
        body: { rationale: rationale.value },
      }),
    );
  } catch (error) {
    refreshAdmin();
    return toActionError(error);
  }
  refreshAdmin();
  redirect(`/admin/accounts/${accountId}?done=revoked&at=${at()}`);
}

export async function setAccountState(_previous: FormState, formData: FormData): Promise<FormState> {
  const accountId = field(formData, "accountId");
  if (!isUuid(accountId)) return { ok: false, code: "validation_failed", message: RELOAD };
  const state = field(formData, "state");
  const rationale = readRationale(field(formData, "rationale"));
  const errors: Record<string, string> = {};
  if (!isStateChoice(state)) errors.state = "Chọn trạng thái mới.";
  if (rationale.problem) errors.rationale = rationale.problem;
  if (!isStateChoice(state) || rationale.problem) return invalid(errors);
  try {
    unwrap(
      await (
        await api()
      ).POST("/api/v1/admin/accounts/{accountID}/state", {
        params: { path: { accountID: accountId } },
        body: { state, rationale: rationale.value },
      }),
    );
  } catch (error) {
    refreshAdmin();
    return toActionError(error);
  }
  refreshAdmin();
  redirect(`/admin/accounts/${accountId}?done=state-${state.toLowerCase()}&at=${at()}`);
}

/* Moderation. */

export async function assignCase(_previous: FormState, formData: FormData): Promise<FormState> {
  const caseId = field(formData, "caseId");
  if (!isUuid(caseId)) return { ok: false, code: "validation_failed", message: RELOAD };
  try {
    unwrap(await (await api()).POST("/api/v1/admin/moderation/cases/{caseID}/assign", { params: { path: { caseID: caseId } } }));
  } catch (error) {
    refreshAdmin();
    return toActionError(error);
  }
  refreshAdmin();
  redirect(`/admin/moderation/${caseId}?done=assigned&at=${at()}`);
}

export async function decideCase(_previous: FormState, formData: FormData): Promise<FormState> {
  const caseId = field(formData, "caseId");
  if (!isUuid(caseId)) return { ok: false, code: "validation_failed", message: RELOAD };
  // The decision is itself the reason: both parties read it on "Báo cáo của tôi".
  const decision = readRationale(field(formData, "decision"), DECISION_MAX);
  if (decision.problem) return invalid({ decision: decision.problem.replace("Ghi lý do", "Ghi quyết định") });
  const resolved = field(formData, "resolved") === "on";
  try {
    unwrap(
      await (
        await api()
      ).POST("/api/v1/admin/moderation/cases/{caseID}/decide", {
        params: { path: { caseID: caseId } },
        body: { decision: decision.value, resolved },
      }),
    );
  } catch (error) {
    refreshAdmin();
    return toActionError(error);
  }
  refreshAdmin();
  redirect(`/admin/moderation/${caseId}?done=${resolved ? "closed" : "decided"}&at=${at()}`);
}

const ATTENDANCE_STATUSES = new Set(["CHECKED_IN", "NO_SHOW", "UNKNOWN"]);

export async function correctAttendance(_previous: FormState, formData: FormData): Promise<FormState> {
  const caseId = field(formData, "caseId");
  const participationId = field(formData, "subjectId");
  const key = field(formData, "key");
  const status = field(formData, "status");
  if (!isUuid(caseId) || !isUuid(participationId) || !usableKey(key)) return { ok: false, code: "validation_failed", message: RELOAD };
  const reason = readRationale(field(formData, "rationale"));
  const errors: Record<string, string> = {};
  if (!ATTENDANCE_STATUSES.has(status)) errors.status = "Chọn điểm danh đúng.";
  if (reason.problem) errors.rationale = reason.problem;
  if (Object.keys(errors).length > 0) return invalid(errors);
  try {
    unwrap(
      await (
        await api()
      ).POST("/api/v1/admin/attendance/{participationID}/corrections", {
        params: { path: { participationID: participationId }, header: { "Idempotency-Key": key } },
        body: { caseId, status: status as "CHECKED_IN" | "NO_SHOW" | "UNKNOWN", reason: reason.value },
      }),
    );
  } catch (error) {
    refreshAdmin();
    return toActionError(error);
  }
  refreshAdmin();
  redirect(`/admin/moderation/${caseId}?done=corrected&at=${at()}`);
}

function scale(raw: string): number | null {
  return /^[1-5]$/.test(raw) ? Number(raw) : null;
}

export async function correctReview(_previous: FormState, formData: FormData): Promise<FormState> {
  const caseId = field(formData, "caseId");
  const reviewId = field(formData, "subjectId");
  const key = field(formData, "key");
  if (!isUuid(caseId) || !isUuid(reviewId) || !usableKey(key)) return { ok: false, code: "validation_failed", message: RELOAD };
  const matchQuality = scale(field(formData, "matchQuality"));
  const hostRating = scale(field(formData, "hostRating"));
  const skillFeedback = field(formData, "skillFeedback");
  const tags = formData.getAll("tags").filter((tag): tag is string => typeof tag === "string");
  const reason = readRationale(field(formData, "rationale"));
  const errors: Record<string, string> = {};
  if (matchQuality === null) errors.matchQuality = "Chọn từ 1 đến 5.";
  if (hostRating === null) errors.hostRating = "Chọn từ 1 đến 5.";
  if (!SKILL_FEEDBACK.some((option) => option.value === skillFeedback)) errors.skillFeedback = "Chọn một nhận xét trình độ.";
  if (!tags.every((tag) => REVIEW_TAGS.some((option) => option.value === tag))) errors.tags = "Tải lại trang rồi chọn lại.";
  if (reason.problem) errors.rationale = reason.problem;
  if (Object.keys(errors).length > 0 || matchQuality === null || hostRating === null) return invalid(errors);
  try {
    unwrap(
      await (
        await api()
      ).POST("/api/v1/admin/reviews/{reviewID}/corrections", {
        params: { path: { reviewID: reviewId }, header: { "Idempotency-Key": key } },
        body: {
          caseId,
          matchQuality,
          hostRating,
          skillFeedback: skillFeedback as SkillFeedback,
          tags: tags as ReviewTag[],
          reason: reason.value,
        },
      }),
    );
  } catch (error) {
    refreshAdmin();
    return toActionError(error);
  }
  refreshAdmin();
  redirect(`/admin/moderation/${caseId}?done=corrected&at=${at()}`);
}

/* Venues. */

function refreshVenues(venueId: string) {
  refreshAdmin();
  revalidatePath("/venues");
  revalidatePath(`/venues/${venueId}`);
}

/** Saves the editor: a new venue is created as a draft, an existing one replaced in full (PUT). */
export async function saveVenue(_previous: FormState, formData: FormData): Promise<FormState> {
  const venueId = field(formData, "venueId");
  if (venueId && !isUuid(venueId)) return { ok: false, code: "validation_failed", message: RELOAD };
  const current = venueId ? await getAdminVenue(venueId) : null;
  if (venueId && !current) return { ok: false, code: "not_found", message: "Sân này không còn. Tải lại danh sách sân." };
  const { request, errors } = readVenueDraft((name) => field(formData, name), current?.photos ?? [], new Date());
  if (!request) return invalid(errors);
  let id = venueId;
  try {
    const client = await api();
    if (venueId) {
      unwrap(await client.PUT("/api/v1/venues/{venueID}", { params: { path: { venueID: venueId } }, body: request }));
    } else {
      id = unwrap(await client.POST("/api/v1/venues", { body: request })).id;
    }
  } catch (error) {
    return toActionError(error);
  }
  refreshVenues(id);
  redirect(`/admin/venues/${id}?done=${venueId ? "saved" : "created"}&at=${at()}`);
}

export async function publishVenue(_previous: FormState, formData: FormData): Promise<FormState> {
  const venueId = field(formData, "venueId");
  const venue = isUuid(venueId) ? await getAdminVenue(venueId) : null;
  if (!venue) return { ok: false, code: "not_found", message: "Sân này không còn. Tải lại danh sách sân." };
  // The API answers a missing field with a bare 400; say which ones from the saved venue instead.
  const problem = publishProblem(missingForPublish(venue));
  if (problem) return { ok: false, code: "validation_failed", message: problem };
  try {
    unwrap(await (await api()).POST("/api/v1/venues/{venueID}/publish", { params: { path: { venueID: venueId } } }));
  } catch (error) {
    refreshVenues(venueId);
    return toActionError(error);
  }
  refreshVenues(venueId);
  redirect(`/admin/venues/${venueId}?done=published&at=${at()}`);
}

export async function hideVenue(_previous: FormState, formData: FormData): Promise<FormState> {
  const venueId = field(formData, "venueId");
  if (!isUuid(venueId)) return { ok: false, code: "validation_failed", message: RELOAD };
  try {
    unwrap(await (await api()).POST("/api/v1/venues/{venueID}/hide", { params: { path: { venueID: venueId } } }));
  } catch (error) {
    refreshVenues(venueId);
    return toActionError(error);
  }
  refreshVenues(venueId);
  redirect(`/admin/venues/${venueId}?done=hidden&at=${at()}`);
}
