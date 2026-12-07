"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { invalid, type FormState } from "@/lib/actions/form";
import { toActionError } from "@/lib/actions/result";
import { readApplication } from "@/lib/matches/authoring";

/**
 * Sends the organizer application (D-24). The page then shows what the API holds; an application
 * already waiting (409 conflict, a second tab) lands on the same page, which shows that one.
 */
export async function applyToOrganize(_previous: FormState, formData: FormData): Promise<FormState> {
  const { reason, contact, errors } = readApplication(formData);
  if (Object.keys(errors).length > 0) return invalid(errors);
  try {
    unwrap(await (await api()).POST("/api/v1/organizer-applications", { body: { reason, contact } }));
  } catch (error) {
    const result = toActionError(error);
    if (result.ok || result.code !== "conflict") return result;
  }
  revalidatePath("/profile/organizer");
  redirect("/profile/organizer?sent=1");
}
