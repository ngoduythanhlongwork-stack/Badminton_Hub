"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { field, invalid, type FormState } from "@/lib/actions/form";
import { toActionError } from "@/lib/actions/result";
import { internalPath } from "@/lib/navigation";
import { onboardingUrl, readStep, toDraft, UNDERAGE, type StepNumber } from "@/lib/players/profile";

/*
 * Onboarding saves a draft after every step (PL-BR02), so leaving and coming back resumes where
 * the player stopped. The API takes a full snapshot, so each save re-reads the draft and replaces
 * only this step's answers. Redirects happen outside try/catch so Next can act on them.
 */

export async function saveOnboardingStep(_previous: FormState, formData: FormData): Promise<FormState> {
  const step = Number(field(formData, "step"));
  if (step !== 1 && step !== 2 && step !== 3)
    return { ok: false, code: "validation_failed", message: "Bước này không tồn tại. Tải lại trang." };
  const { patch, errors } = readStep(step, formData, new Date());
  if (Object.keys(errors).length > 0) return invalid(errors);
  try {
    const client = await api();
    const current = unwrap(await client.GET("/api/v1/me/onboarding"));
    unwrap(await client.PUT("/api/v1/me/onboarding", { body: { ...toDraft(current), ...patch } }));
  } catch (error) {
    return toActionError(error);
  }
  // Step 1 sets the display name the app frame shows; layouts are not re-rendered on navigation otherwise.
  if (step === 1) revalidatePath("/", "layout");
  redirect(onboardingUrl((step + 1) as StepNumber, internalPath(field(formData, "next"))));
}

export async function completeOnboarding(_previous: FormState, formData: FormData): Promise<FormState> {
  try {
    unwrap(await (await api()).POST("/api/v1/me/onboarding/complete"));
  } catch (error) {
    const result = toActionError(error);
    if (result.ok) return result;
    if (result.code === "adult_eligibility_required") {
      return { ...result, message: `${UNDERAGE} Nếu bạn nhập nhầm ngày sinh, sửa ở bước 1.` };
    }
    if (result.code === "validation_failed") {
      return { ...result, message: "Hồ sơ còn thiếu thông tin. Kiểm tra lại từng bước ở trên." };
    }
    return result;
  }
  // The app frame shows the display name; layouts are not re-rendered on navigation unless revalidated.
  revalidatePath("/", "layout");
  redirect(internalPath(field(formData, "next")) ?? "/matches?onboarded=1");
}
