"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { invalid, type FormState } from "@/lib/actions/form";
import { toActionError } from "@/lib/actions/result";
import { readProfileEdit, toDraft } from "@/lib/players/profile";

/**
 * Saves the whole profile after onboarding (PL-02). The date of birth is carried over unchanged:
 * after onboarding only support can change it (D-10). Changing level keeps review history.
 */
export async function updateProfile(_previous: FormState, formData: FormData): Promise<FormState> {
  const { patch, errors } = readProfileEdit(formData, new Date());
  if (Object.keys(errors).length > 0) return invalid(errors);
  try {
    const client = await api();
    const current = unwrap(await client.GET("/api/v1/me/onboarding"));
    unwrap(await client.PUT("/api/v1/me/onboarding", { body: { ...toDraft(current), ...patch } }));
  } catch (error) {
    return toActionError(error);
  }
  // The app frame shows the display name; layouts are not re-rendered on navigation unless revalidated.
  revalidatePath("/", "layout");
  redirect("/profile?saved=1");
}
