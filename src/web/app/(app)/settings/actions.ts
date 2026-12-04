"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { field, type FormState } from "@/lib/actions/form";
import { toActionError } from "@/lib/actions/result";

/*
 * Settings change only after the API confirms: the page re-renders from the server's answer, and
 * the form announces what changed. No optimistic switch that could show a state the server refused.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function setEmailReminders(_previous: FormState<{ emailReminders: boolean }>, formData: FormData): Promise<FormState<{ emailReminders: boolean }>> {
  const value = field(formData, "emailReminders");
  if (value !== "on" && value !== "off") return { ok: false, code: "validation_failed", message: "Lựa chọn không hợp lệ. Tải lại trang." };
  try {
    const saved = unwrap(await (await api()).PUT("/api/v1/me/notification-preferences", { body: { emailReminders: value === "on" } }));
    revalidatePath("/settings");
    return { ok: true, data: { emailReminders: saved.emailReminders } };
  } catch (error) {
    return toActionError(error);
  }
}

/** The row disappears once unblocked, so the confirmation is shown by the page (?unblocked=1), not the row. */
export async function unblock(_previous: FormState, formData: FormData): Promise<FormState> {
  const accountId = field(formData, "accountId");
  if (!UUID.test(accountId)) return { ok: false, code: "validation_failed", message: "Không xác định được người chơi. Tải lại trang." };
  try {
    unwrap(await (await api()).DELETE("/api/v1/me/blocks/{accountID}", { params: { path: { accountID: accountId } } }));
  } catch (error) {
    return toActionError(error);
  }
  redirect("/settings?unblocked=1");
}
