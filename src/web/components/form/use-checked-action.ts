"use client";

import { startTransition, useActionState, useEffect, useRef, useState, type SubmitEvent } from "react";
import type { FormState } from "@/lib/actions/form";
import { useErrorFocus } from "./use-error-focus";

type FieldErrors = Record<string, string>;

/**
 * A Server Action form for uncontrolled fields: the same check runs in the browser first (and again
 * on the server), and the action is dispatched by hand so React does not reset the form when the
 * server answers with an error: what the player typed stays. Without JavaScript the form still posts
 * through `formAction`.
 */
export function useCheckedAction<T>(
  action: (previous: FormState<T>, formData: FormData) => Promise<FormState<T>>,
  check: (formData: FormData) => FieldErrors,
) {
  const [state, formAction, pending] = useActionState<FormState<T>, FormData>(action, null);
  const [clientErrors, setClientErrors] = useState<FieldErrors | null>(null);
  const [rejected, setRejected] = useState(0);
  const form = useRef<HTMLFormElement>(null);
  const alert = useErrorFocus(state, form);

  useEffect(() => {
    if (rejected > 0) form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [rejected]);

  function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const found = check(data);
    if (Object.keys(found).length > 0) {
      setClientErrors(found);
      setRejected((count) => count + 1);
      return;
    }
    setClientErrors(null);
    startTransition(() => formAction(data));
  }

  const failure = state && !state.ok ? state : null;
  const errors: FieldErrors = clientErrors ?? failure?.fieldErrors ?? {};
  return { state, failure, pending, errors, form, alert, onSubmit, formAction };
}
