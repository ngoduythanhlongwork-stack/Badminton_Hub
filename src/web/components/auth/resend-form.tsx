"use client";

import { useActionState, useEffect, useRef } from "react";
import { resendVerification, type FormState } from "@/app/(auth)/actions";
import { Button } from "@/components/ui/button";
import { FormAlert, FormStatus } from "@/components/form/form-message";
import { SubmitButton, TextField } from "@/components/form/fields";
import { useErrorFocus } from "@/components/form/use-error-focus";

export const RESENT = "Đã gửi lại email xác minh. Mở liên kết trong email để kích hoạt tài khoản; nếu không thấy, xem cả mục Thư rác.";

/**
 * "Gửi lại email xác minh".
 * - `email` given: one button, because the address is already known.
 * - `onSent`: the form lives inside another message (the login alert). It reports success to its
 *   parent, which replaces the alert with a status, instead of showing a second box inside it.
 * - otherwise it asks for the address first.
 */
export function ResendVerificationForm({ email, onSent }: { email?: string; onSent?: () => void }) {
  const [state, action, pending] = useActionState<FormState, FormData>(resendVerification, null);
  const form = useRef<HTMLFormElement>(null);
  const alert = useErrorFocus(onSent ? null : state, form);
  const failure = state && !state.ok ? state : null;

  useEffect(() => {
    if (state?.ok) onSent?.();
  }, [state, onSent]);

  if (onSent) {
    return (
      <form ref={form} action={action} noValidate className="space-y-2 pt-1">
        <input type="hidden" name="email" value={email ?? ""} />
        <Button type="submit" variant="outline" size="sm" disabled={pending}>
          {pending ? "Đang gửi…" : "Gửi lại email xác minh"}
        </Button>
        {failure && (
          <p role="alert" className="font-medium text-destructive">
            {failure.fieldErrors?.email ?? failure.message}
          </p>
        )}
      </form>
    );
  }

  return (
    <form ref={form} action={action} noValidate className="space-y-4">
      {state?.ok && <FormStatus>{RESENT}</FormStatus>}
      {failure && !failure.fieldErrors && <FormAlert ref={alert}>{failure.message}</FormAlert>}
      {email ? (
        <input type="hidden" name="email" value={email} />
      ) : (
        <TextField
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          required
          error={failure?.fieldErrors?.email}
        />
      )}
      <SubmitButton pending="Đang gửi…" variant={email ? "outline" : "primary"}>
        Gửi lại email xác minh
      </SubmitButton>
    </form>
  );
}
