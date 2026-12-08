"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { field, invalid, type FormState } from "@/lib/actions/form";
import { toActionError } from "@/lib/actions/result";
import { readRationale } from "@/lib/admin/commands";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { isUuid } from "@/lib/ids";

/**
 * The player's one appeal of a decided case (plan F10). The API holds the rules: once per case (by
 * either party), within 7 days of the decision; its answer is final and the page re-reads afterwards.
 */
export async function appealCase(_previous: FormState, formData: FormData): Promise<FormState> {
  const caseId = field(formData, "caseId");
  if (!isUuid(caseId)) return { ok: false, code: "validation_failed", message: "Không gửi được kháng nghị. Tải lại trang rồi thử lại." };
  const reason = readRationale(field(formData, "reason"));
  if (reason.problem) return invalid({ reason: reason.value ? reason.problem : "Viết lý do kháng nghị để Admin xem lại." });
  try {
    unwrap(
      await (
        await api()
      ).POST("/api/v1/moderation/cases/{caseID}/appeal", { params: { path: { caseID: caseId } }, body: { reason: reason.value } }),
    );
  } catch (error) {
    revalidatePath("/reports");
    return toActionError(error);
  }
  revalidatePath("/reports");
  redirect(`/reports?done=appealed&at=${Date.now().toString(36)}`);
}
