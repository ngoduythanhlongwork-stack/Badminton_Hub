"use client";

import { useActionState, useCallback, useEffect, useRef, useState, type SubmitEvent } from "react";
import { login, type FormState } from "@/app/(auth)/actions";
import { emailProblem } from "@/lib/auth/password";
import { AuthHeading } from "./auth-heading";
import { PasswordField, SubmitButton, TextField } from "@/components/form/fields";
import { FormAlert, FormStatus } from "@/components/form/form-message";
import { RESENT, ResendVerificationForm } from "./resend-form";
import { TextLink } from "@/components/form/text-link";
import { focusField, useErrorFocus } from "@/components/form/use-error-focus";

const NOTICES = {
  verified: "Email đã được xác minh. Đăng nhập để bắt đầu tìm kèo.",
  reset: "Đã đổi mật khẩu. Đăng nhập bằng mật khẩu mới.",
  "logged-out": "Bạn đã đăng xuất.",
  // The API ended the session (plan F10): the account was locked or its sessions were revoked.
  ended: "Phiên đăng nhập đã kết thúc. Hãy đăng nhập lại.",
} as const;

export type LoginNotice = keyof typeof NOTICES;

type Errors = { email?: string | null; password?: string | null };

export function LoginForm({ next, notice }: { next: string; notice: LoginNotice | null }) {
  const [state, action] = useActionState<FormState, FormData>(login, null);
  const [email, setEmail] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  // The failed login the verification email was resent for; a new attempt brings the alert back.
  const [resentFor, setResentFor] = useState<FormState>(null);
  const form = useRef<HTMLFormElement>(null);
  const status = useRef<HTMLDivElement>(null);
  const alert = useErrorFocus(state, form);
  const failure = state && !state.ok ? state : null;
  const unverified = failure?.code === "account_unavailable";
  const resent = unverified && resentFor === state;
  const onSent = useCallback(() => setResentFor(state), [state]);

  useEffect(() => {
    if (resent) status.current?.focus();
  }, [resent]);

  function check(event: SubmitEvent<HTMLFormElement>) {
    const password = String(new FormData(event.currentTarget).get("password") ?? "");
    const found: Errors = { email: emailProblem(email), password: password ? null : "Nhập mật khẩu." };
    setErrors(found);
    const first = (["email", "password"] as const).find((name) => found[name]);
    if (first) {
      event.preventDefault();
      focusField(event.currentTarget, first);
    }
  }

  return (
    <>
      <AuthHeading title="Đăng nhập" />
      <div className="space-y-5">
        {notice && !failure && <FormStatus>{NOTICES[notice]}</FormStatus>}
        {resent && <FormStatus ref={status}>{RESENT}</FormStatus>}
        {failure && !failure.fieldErrors && !resent && (
          <FormAlert ref={alert}>
            <p>{failure.message}</p>
            {unverified && <ResendVerificationForm email={email.trim()} onSent={onSent} />}
          </FormAlert>
        )}
        <form ref={form} action={action} onSubmit={check} noValidate className="space-y-5">
          <input type="hidden" name="next" value={next} />
          <TextField
            label="Email"
            name="email"
            type="email"
            autoComplete="username"
            inputMode="email"
            required
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              setErrors((current) => ({ ...current, email: null }));
            }}
            error={errors.email ?? failure?.fieldErrors?.email}
          />
          <div className="space-y-1">
            <PasswordField
              label="Mật khẩu"
              name="password"
              autoComplete="current-password"
              required
              onChange={() => setErrors((current) => ({ ...current, password: null }))}
              error={errors.password ?? failure?.fieldErrors?.password}
            />
            <p className="text-right text-[0.9375rem]">
              <TextLink href="/forgot-password" className="min-h-11">
                Quên mật khẩu?
              </TextLink>
            </p>
          </div>
          <SubmitButton pending="Đang đăng nhập…">Đăng nhập</SubmitButton>
        </form>
      </div>
      <p className="mt-8 text-[0.9375rem] text-ink-muted">
        Chưa có tài khoản? <TextLink href="/register">Tạo tài khoản</TextLink>
      </p>
    </>
  );
}
