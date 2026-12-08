"use client";

import { LoaderCircle } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { TextAreaField } from "@/components/form/fields";
import { FormAlert } from "@/components/form/form-message";
import { useCheckedAction } from "@/components/form/use-checked-action";
import { Button } from "@/components/ui/button";
import type { FormState } from "@/lib/actions/form";
import { useIdempotencyKey } from "@/lib/actions/idempotency";
import { readRationale, RATIONALE_MAX } from "@/lib/admin/commands";

type Action = (previous: FormState, formData: FormData) => Promise<FormState>;
type Errors = Record<string, string>;

export type ReasonSpec = {
  /** The form field ("rationale", "decision", "reason"). */
  name: string;
  /** Starts with "Lý do" or names what is written ("Quyết định"). */
  label: string;
  hint: string;
  max?: number;
  /** Said when the box is left empty. */
  missing?: string;
};

/*
 * An admin command that changes something people depend on (plan F10: a permission, an account's state,
 * a case's outcome): the toggle opens an inline panel under it, never a modal, with the question as a
 * focused heading, what will happen, any choice the command needs, the reason the API keeps in its audit,
 * then the confirmation. Closing returns focus to the toggle. The same shell serves the player's appeal.
 */
export function CommandPanel({
  label,
  heading,
  confirm,
  pending,
  dismiss = "Thôi",
  action,
  fields,
  reason,
  extra,
  check,
  toggleVariant = "outline",
  onOpenChange,
  children,
}: {
  label: string;
  heading: string;
  confirm: string;
  pending: string;
  dismiss?: string;
  action: Action;
  fields: Record<string, string>;
  /** null for a command whose API takes no reason (hiding a venue): the panel is a confirmation only. */
  reason: ReasonSpec | null;
  /** Fields before the reason (the new state, "Đóng báo cáo"), given the current errors. */
  extra?: (errors: Errors) => ReactNode;
  /** Checks on the extra fields, run in the browser before sending. */
  check?: (data: FormData) => Errors;
  toggleVariant?: "outline" | "court";
  /** Told when the panel opens or closes, so the commands beside it can step aside. */
  onOpenChange?: (open: boolean) => void;
  /** What will happen, said before anything is chosen. */
  children?: ReactNode;
}) {
  const [open, setOpenState] = useState(false);
  const setOpen = (next: boolean) => {
    setOpenState(next);
    onOpenChange?.(next);
  };
  const panelId = useId();
  const toggle = useRef<HTMLButtonElement>(null);
  const opened = useRef(false);

  useEffect(() => {
    if (!open && opened.current) toggle.current?.focus();
    opened.current = open;
  }, [open]);

  if (!open) {
    return (
      <Button ref={toggle} variant={toggleVariant} onClick={() => setOpen(true)} className="max-sm:w-full">
        {label}
      </Button>
    );
  }
  return (
    <CommandForm
      id={panelId}
      heading={heading}
      confirm={confirm}
      pendingLabel={pending}
      dismiss={dismiss}
      action={action}
      fields={fields}
      reason={reason}
      extra={extra}
      check={check}
      onClose={() => setOpen(false)}
    >
      {children}
    </CommandForm>
  );
}

function CommandForm({
  id,
  heading,
  confirm,
  pendingLabel,
  dismiss,
  action,
  fields,
  reason,
  extra,
  check,
  onClose,
  children,
}: {
  id: string;
  heading: string;
  confirm: string;
  pendingLabel: string;
  dismiss: string;
  action: Action;
  fields: Record<string, string>;
  reason: ReasonSpec | null;
  extra?: (errors: Errors) => ReactNode;
  check?: (data: FormData) => Errors;
  onClose: () => void;
  children?: ReactNode;
}) {
  const headingId = useId();
  const title = useRef<HTMLHeadingElement>(null);
  const { key } = useIdempotencyKey();
  const { failure, pending, errors, form, alert, onSubmit, formAction } = useCheckedAction(action, (data): Errors => {
    const found: Errors = { ...check?.(data) };
    if (reason) {
      const { problem } = readRationale(String(data.get(reason.name) ?? ""), reason.max ?? RATIONALE_MAX);
      if (problem) found[reason.name] = reason.missing && !String(data.get(reason.name) ?? "").trim() ? reason.missing : problem;
    }
    return found;
  });

  useEffect(() => title.current?.focus(), []);

  return (
    <section
      id={id}
      aria-labelledby={headingId}
      // The panel swaps in for its button (it is not a disclosure); Escape puts the button back, as "Thôi" does.
      onKeyDown={(event) => {
        if (event.key === "Escape" && !pending) onClose();
      }}
      className="w-full max-w-[44rem] space-y-4 border-2 border-ink bg-card p-4 sm:p-5"
    >
      <h3 id={headingId} ref={title} tabIndex={-1} className="font-display text-[1.375rem] leading-tight font-bold text-balance text-ink">
        {heading}
      </h3>
      {children}
      <form ref={form} action={formAction} onSubmit={onSubmit} noValidate className="space-y-4">
        {Object.entries(fields).map(([name, value]) => (
          <input key={name} type="hidden" name={name} value={value} />
        ))}
        <input type="hidden" name="key" value={key} />
        {extra?.(errors)}
        {reason && (
          <TextAreaField
            label={reason.label}
            name={reason.name}
            hint={reason.hint}
            rows={3}
            maxLength={reason.max ?? RATIONALE_MAX}
            error={errors[reason.name]}
          />
        )}
        {failure && !failure.fieldErrors && (
          <FormAlert ref={alert}>
            <p>{failure.message}</p>
          </FormAlert>
        )}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <Button type="submit" variant="outline" disabled={pending} className="max-sm:w-full">
            {pending && <LoaderCircle className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}
            {pending ? pendingLabel : confirm}
          </Button>
          <Button type="button" variant="link" size="inline" disabled={pending} onClick={onClose} className="min-h-11">
            {dismiss}
          </Button>
        </div>
        <p role="status" className="sr-only">
          {pending ? pendingLabel : ""}
        </p>
      </form>
    </section>
  );
}

/** A one-press admin command with no reason (taking a case): a form so it works without JavaScript, with its error in place. */
export function CommandButton({
  label,
  pending: pendingLabel,
  action,
  fields,
  variant = "court",
}: {
  label: string;
  pending: string;
  action: Action;
  fields: Record<string, string>;
  variant?: "court" | "outline";
}) {
  const { failure, pending, form, alert, onSubmit, formAction } = useCheckedAction(action, () => ({}));
  return (
    <form ref={form} action={formAction} onSubmit={onSubmit} className="space-y-3">
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      {failure && (
        <FormAlert ref={alert}>
          <p>{failure.message}</p>
        </FormAlert>
      )}
      <Button type="submit" variant={variant} disabled={pending} className="max-sm:w-full">
        {pending && <LoaderCircle className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}
        {pending ? pendingLabel : label}
      </Button>
    </form>
  );
}
