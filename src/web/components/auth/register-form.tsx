"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState, type SubmitEvent } from "react";
import { register, type FormState } from "@/app/(auth)/actions";
import { emailProblem, NEW_PASSWORD_HINT, passwordProblem } from "@/lib/auth/password";
import { AuthHeading } from "./auth-heading";
import { PasswordField, SubmitButton, TextField } from "@/components/form/fields";
import { FormAlert } from "@/components/form/form-message";
import { ResendVerificationForm } from "./resend-form";
import { TextLink } from "@/components/form/text-link";
import { focusField, useErrorFocus } from "@/components/form/use-error-focus";

type Errors = { email?: string | null; password?: string | null };

export function RegisterForm() {
  const [state, action] = useActionState<FormState<{ email: string }>, FormData>(register, null);
  // Controlled, so a server error (e.g. the address is taken) does not wipe a long passphrase.
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const form = useRef<HTMLFormElement>(null);
  const alert = useErrorFocus(state, form);

  if (state?.ok) return <CheckInbox email={state.data.email} />;

  const serverErrors = state && !state.ok ? state.fieldErrors : undefined;

  function check(event: SubmitEvent<HTMLFormElement>) {
    const found: Errors = { email: emailProblem(email), password: passwordProblem(password) };
    setErrors(found);
    const first = (["email", "password"] as const).find((name) => found[name]);
    if (first) {
      event.preventDefault();
      focusField(event.currentTarget, first);
    }
  }

  return (
    <>
      <AuthHeading title="Tạo tài khoản">Một tài khoản để tìm kèo, tham gia và sau này tự tổ chức kèo.</AuthHeading>
      <form ref={form} action={action} onSubmit={check} noValidate className="space-y-5">
        {state && !state.ok && !state.fieldErrors && (
          <FormAlert ref={alert}>
            {state.code === "email_already_registered" ? (
              <p>
                Email này đã có tài khoản. Hãy{" "}
                <Link href="/login" className="font-semibold text-court underline underline-offset-4">
                  đăng nhập
                </Link>{" "}
                hoặc{" "}
                <Link href="/forgot-password" className="font-semibold text-court underline underline-offset-4">
                  đặt lại mật khẩu
                </Link>
                .
              </p>
            ) : (
              <p>{state.message}</p>
            )}
          </FormAlert>
        )}
        <TextField
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          required
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
            setErrors((current) => ({ ...current, email: null }));
          }}
          error={errors.email ?? serverErrors?.email}
        />
        <PasswordField
          label="Mật khẩu"
          name="password"
          autoComplete="new-password"
          required
          hint={NEW_PASSWORD_HINT}
          value={password}
          onChange={(event) => {
            setPassword(event.target.value);
            setErrors((current) => ({ ...current, password: null }));
          }}
          onBlur={() => {
            if (password) setErrors((current) => ({ ...current, password: passwordProblem(password) }));
          }}
          error={errors.password ?? serverErrors?.password}
        />
        <SubmitButton pending="Đang tạo tài khoản…">Tạo tài khoản</SubmitButton>
      </form>
      <p className="mt-8 text-[0.9375rem] text-ink-muted">
        Đã có tài khoản? <TextLink href="/login">Đăng nhập</TextLink>
      </p>
    </>
  );
}

/** Replaces the form after registration. Focus moves to the heading so screen readers announce the change. */
function CheckInbox({ email }: { email: string }) {
  const heading = useRef<HTMLDivElement>(null);
  useEffect(() => heading.current?.focus(), []);
  return (
    <div>
      <div ref={heading} tabIndex={-1} className="outline-none">
        <AuthHeading title="Kiểm tra hộp thư">
          Chúng tôi vừa gửi liên kết xác minh tới <strong className="font-semibold [overflow-wrap:anywhere] text-ink">{email}</strong>. Mở
          liên kết đó để kích hoạt tài khoản, rồi đăng nhập.
        </AuthHeading>
      </div>
      <div className="space-y-6">
        <p className="text-[0.9375rem] leading-relaxed text-ink-muted">Không thấy email sau vài phút? Xem cả mục Thư rác, hoặc gửi lại.</p>
        <ResendVerificationForm email={email} />
        <p className="text-[0.9375rem] text-ink-muted">
          Nhập sai email?{" "}
          <a href="/register" className="inline-flex min-h-6 items-center font-semibold text-court underline underline-offset-4 hover:text-court-deep">
            Đăng ký lại
          </a>
        </p>
      </div>
    </div>
  );
}
