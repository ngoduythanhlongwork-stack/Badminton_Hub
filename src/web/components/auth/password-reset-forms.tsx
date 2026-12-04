"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState, type SubmitEvent } from "react";
import { forgotPassword, resetPassword, type FormState } from "@/app/(auth)/actions";
import { emailProblem, NEW_PASSWORD_HINT, passwordProblem } from "@/lib/auth/password";
import { PasswordField, SubmitButton, TextField } from "@/components/form/fields";
import { FormAlert, FormStatus } from "@/components/form/form-message";
import { focusField, useErrorFocus } from "@/components/form/use-error-focus";

/**
 * After sending, the form gives way to a confirmation that echoes the address and offers to send
 * again. The wording never says whether the address has an account.
 */
export function ForgotPasswordForm() {
  const [state, action] = useActionState<FormState, FormData>(forgotPassword, null);
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const status = useRef<HTMLDivElement>(null);
  const alert = useErrorFocus(state, form);
  const failure = state && !state.ok ? state : null;
  const sent = state?.ok === true && sentTo !== null;

  useEffect(() => {
    if (sent) status.current?.focus();
  }, [sent, state]);

  function check(event: SubmitEvent<HTMLFormElement>) {
    const problem = emailProblem(email);
    setError(problem);
    if (problem) {
      event.preventDefault();
      focusField(event.currentTarget, "email");
      return;
    }
    setSentTo(email.trim());
  }

  return (
    <form ref={form} action={action} onSubmit={check} noValidate className="space-y-5">
      {sent ? (
        <>
          <FormStatus ref={status}>
            Nếu <strong className="font-semibold [overflow-wrap:anywhere]">{sentTo}</strong> có tài khoản, chúng tôi đã gửi tới đó liên kết đặt
            lại mật khẩu. Mở liên kết trong email; nếu không thấy, xem cả mục Thư rác.
          </FormStatus>
          <input type="hidden" name="email" value={sentTo} />
          <SubmitButton pending="Đang gửi…" variant="outline">
            Gửi lại liên kết
          </SubmitButton>
        </>
      ) : (
        <>
          {failure && !failure.fieldErrors && <FormAlert ref={alert}>{failure.message}</FormAlert>}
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
              setError(null);
            }}
            error={error ?? failure?.fieldErrors?.email}
          />
          <SubmitButton pending="Đang gửi…">Gửi liên kết đặt lại</SubmitButton>
        </>
      )}
    </form>
  );
}

type ResetErrors = { password?: string | null; confirm?: string | null };

export function ResetPasswordForm({ token }: { token: string }) {
  const [state, action] = useActionState<FormState, FormData>(resetPassword, null);
  // Controlled, so a server error does not wipe two long passwords.
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<ResetErrors>({});
  const form = useRef<HTMLFormElement>(null);
  const alert = useErrorFocus(state, form);
  const failure = state && !state.ok ? state : null;

  function check(event: SubmitEvent<HTMLFormElement>) {
    const found: ResetErrors = {
      password: passwordProblem(password),
      confirm: confirm === password ? null : "Hai mật khẩu chưa khớp.",
    };
    setErrors(found);
    const first = (["password", "confirm"] as const).find((name) => found[name]);
    if (first) {
      event.preventDefault();
      focusField(event.currentTarget, first);
    }
  }

  return (
    <form ref={form} action={action} onSubmit={check} noValidate className="space-y-5">
      {failure && !failure.fieldErrors && (
        <FormAlert ref={alert}>
          {failure.code === "invalid_or_expired_token" ? (
            <p>
              Liên kết đặt lại không hợp lệ hoặc đã hết hạn.{" "}
              <Link href="/forgot-password" className="font-semibold text-court underline underline-offset-4">
                Yêu cầu liên kết mới
              </Link>
              .
            </p>
          ) : (
            <p>{failure.message}</p>
          )}
        </FormAlert>
      )}
      <input type="hidden" name="token" value={token} />
      <PasswordField
        label="Mật khẩu mới"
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
        error={errors.password ?? failure?.fieldErrors?.password}
      />
      <PasswordField
        label="Nhập lại mật khẩu mới"
        name="confirm"
        autoComplete="new-password"
        required
        value={confirm}
        onChange={(event) => {
          setConfirm(event.target.value);
          setErrors((current) => ({ ...current, confirm: null }));
        }}
        error={errors.confirm ?? failure?.fieldErrors?.confirm}
      />
      <SubmitButton pending="Đang đổi mật khẩu…">Đổi mật khẩu</SubmitButton>
    </form>
  );
}
