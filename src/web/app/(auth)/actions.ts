"use server";

import { redirect } from "next/navigation";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { toActionError, type ActionResult } from "@/lib/actions/result";
import { emailProblem, passwordProblem } from "@/lib/auth/password";
import { safeNext } from "@/lib/navigation";
import { getSession } from "@/lib/session/session";

/*
 * Server Actions for the auth screens. Each validates again on the server (the form checks first
 * only to answer sooner), calls the API without the session's token, and returns an ActionResult
 * the form renders. Redirects happen outside try/catch so Next can act on them.
 */

export type FormState<T = null> = ActionResult<T> | null;

const CHECK_FIELDS = "Kiểm tra lại các ô được đánh dấu.";

function field(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

function invalid(fieldErrors: Record<string, string>): ActionResult<never> {
  return { ok: false, code: "validation_failed", message: CHECK_FIELDS, fieldErrors };
}

function problems(entries: Record<string, string | null>): Record<string, string> | null {
  const found = Object.fromEntries(Object.entries(entries).filter((entry): entry is [string, string] => entry[1] !== null));
  return Object.keys(found).length > 0 ? found : null;
}

export async function register(_previous: FormState<{ email: string }>, formData: FormData): Promise<FormState<{ email: string }>> {
  const email = field(formData, "email").trim();
  const password = field(formData, "password");
  const errors = problems({ email: emailProblem(email), password: passwordProblem(password) });
  if (errors) return invalid(errors);
  try {
    const client = await api({ anonymous: true });
    unwrap(await client.POST("/api/v1/auth/register", { body: { email, password } }));
    return { ok: true, data: { email } };
  } catch (error) {
    return toActionError(error);
  }
}

export async function login(_previous: FormState, formData: FormData): Promise<FormState> {
  const email = field(formData, "email").trim();
  const password = field(formData, "password");
  const errors = problems({ email: emailProblem(email), password: password ? null : "Nhập mật khẩu." });
  if (errors) return invalid(errors);
  try {
    const tokens = unwrap(await (await api({ anonymous: true })).POST("/api/v1/auth/login", { body: { email, password } }));
    const me = unwrap(await (await api({ accessToken: tokens.accessToken })).GET("/api/v1/me"));
    const session = await getSession();
    Object.assign(session, tokens, { accountId: me.account.id });
    await session.save();
  } catch (error) {
    const result = toActionError(error);
    if (!result.ok && result.code === "account_unavailable") {
      // The API answers this only after the password matched: the account is unverified or locked.
      return {
        ...result,
        message:
          "Bạn cần xác minh email trước khi đăng nhập: mở liên kết trong email chúng tôi gửi khi bạn đăng ký, hoặc gửi lại bên dưới. Nếu đã xác minh mà vẫn thấy thông báo này, tài khoản đang bị tạm khóa.",
      };
    }
    return result;
  }
  redirect(safeNext(field(formData, "next")));
}

/** Always "sent" when the API accepts: the answer must not reveal whether the address has an account. */
export async function resendVerification(_previous: FormState, formData: FormData): Promise<FormState> {
  const email = field(formData, "email").trim();
  const errors = problems({ email: emailProblem(email) });
  if (errors) return invalid(errors);
  try {
    unwrap(await (await api({ anonymous: true })).POST("/api/v1/auth/resend-verification", { body: { email } }));
    return { ok: true, data: null };
  } catch (error) {
    return toActionError(error);
  }
}

/** Same message whether or not the address has an account (plan F3). */
export async function forgotPassword(_previous: FormState, formData: FormData): Promise<FormState> {
  const email = field(formData, "email").trim();
  const errors = problems({ email: emailProblem(email) });
  if (errors) return invalid(errors);
  try {
    unwrap(await (await api({ anonymous: true })).POST("/api/v1/auth/forgot-password", { body: { email } }));
    return { ok: true, data: null };
  } catch (error) {
    return toActionError(error);
  }
}

export async function resetPassword(_previous: FormState, formData: FormData): Promise<FormState> {
  const token = field(formData, "token");
  const password = field(formData, "password");
  const confirm = field(formData, "confirm");
  const errors = problems({
    password: passwordProblem(password),
    confirm: confirm === password ? null : "Hai mật khẩu chưa khớp.",
  });
  if (errors) return invalid(errors);
  try {
    unwrap(await (await api({ anonymous: true })).POST("/api/v1/auth/reset-password", { body: { token, newPassword: password } }));
  } catch (error) {
    return toActionError(error);
  }
  redirect("/login?reset=1");
}
