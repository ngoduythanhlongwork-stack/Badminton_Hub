"use client";

import { useEffect, useRef, type RefObject } from "react";
import type { ActionResult } from "@/lib/actions/result";

/**
 * After a failed submit, move focus to the first invalid field, or to the form alert when the
 * failure is not about one field, so keyboard and screen reader users land on what to fix.
 */
export function useErrorFocus(state: ActionResult<unknown> | null, form: RefObject<HTMLFormElement | null>) {
  const alert = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!state || state.ok) return;
    const invalid = form.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
    (invalid ?? alert.current)?.focus();
  }, [state, form]);
  return alert;
}

/** Focus the first field a client-side check rejected, before any request is sent. */
export function focusField(form: HTMLFormElement, name: string) {
  const element = form.elements.namedItem(name);
  if (element instanceof HTMLElement) element.focus();
}
