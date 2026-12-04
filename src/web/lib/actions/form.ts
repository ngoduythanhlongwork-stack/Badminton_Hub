import type { ActionResult } from "./result";

/** What a form's useActionState holds: nothing yet, or the last result. */
export type FormState<T = null> = ActionResult<T> | null;

export const CHECK_FIELDS = "Kiểm tra lại các ô được đánh dấu.";

/** A text field from FormData; a missing or file entry reads as "". */
export function field(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

/** The answer for a form whose fields failed the server's own check. */
export function invalid(fieldErrors: Record<string, string>): ActionResult<never> {
  return { ok: false, code: "validation_failed", message: CHECK_FIELDS, fieldErrors };
}
