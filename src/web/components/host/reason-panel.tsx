"use client";

import { CircleAlert, LoaderCircle } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { ChoiceGroup } from "@/components/form/choices";
import { FormAlert } from "@/components/form/form-message";
import { useCheckedAction } from "@/components/form/use-checked-action";
import { Button } from "@/components/ui/button";
import type { FormState } from "@/lib/actions/form";
import { useIdempotencyKey } from "@/lib/actions/idempotency";
import { OTHER_REASON, pickReason, REASON_MAX } from "@/lib/matches/authoring";

type Action = (previous: FormState, formData: FormData) => Promise<FormState>;

/*
 * A Host decision that needs a reason the player will read (reject, remove, cancel the match): an
 * inline panel under what it acts on, never a modal (shape, F7, as in F6). The toggle opens it and
 * focus moves to its heading; closing returns focus to the toggle. The key is made once per panel,
 * so a retry after a dropped connection replays the same command.
 */
export function ReasonToggle({
  label,
  who,
  heading,
  legend,
  presets,
  confirm,
  pending: pendingLabel,
  dismiss,
  action,
  fields,
  withReason = true,
  textLabel = "Lý do gửi người chơi",
  onOpenChange,
  children,
}: {
  label: string;
  /** Who the command is about, read after the label ("Từ chối Vũ Minh Châu"): every row has the same buttons. */
  who?: string;
  heading: string;
  legend: string;
  presets: readonly string[];
  confirm: string;
  pending: string;
  dismiss: string;
  action: Action;
  /** Hidden fields the action needs (ids, the decision). */
  fields: Record<string, string>;
  /** A draft needs no reason from the Host: nobody will read it. */
  withReason?: boolean;
  /** The label of the "Lý do khác" text box: who will read it. */
  textLabel?: string;
  /** Told when the panel opens or closes, so the commands beside it can step aside. */
  onOpenChange?: (open: boolean) => void;
  /** What happens, said before the reason. */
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
      <Button
        ref={toggle}
        variant="outline"
        size="sm"
        aria-expanded={false}
        aria-controls={panelId}
        onClick={() => setOpen(true)}
        className="max-sm:w-full"
      >
        {label}
        {who && <span className="sr-only"> {who}</span>}
      </Button>
    );
  }
  return (
    <ReasonForm
      id={panelId}
      heading={heading}
      legend={legend}
      presets={presets}
      confirm={confirm}
      pendingLabel={pendingLabel}
      dismiss={dismiss}
      action={action}
      fields={fields}
      withReason={withReason}
      textLabel={textLabel}
      onClose={() => setOpen(false)}
    >
      {children}
    </ReasonForm>
  );
}

function ReasonForm({
  id,
  heading,
  legend,
  presets,
  confirm,
  pendingLabel,
  dismiss,
  action,
  fields,
  withReason,
  textLabel,
  onClose,
  children,
}: {
  id: string;
  heading: string;
  legend: string;
  presets: readonly string[];
  confirm: string;
  pendingLabel: string;
  dismiss: string;
  action: Action;
  fields: Record<string, string>;
  withReason: boolean;
  textLabel: string;
  onClose: () => void;
  children?: ReactNode;
}) {
  const headingId = useId();
  const textId = useId();
  const textErrorId = useId();
  const title = useRef<HTMLParagraphElement>(null);
  const [choice, setChoice] = useState("");
  const { key } = useIdempotencyKey();
  const { failure, pending, errors, form, alert, onSubmit, formAction } = useCheckedAction(action, (data): Record<string, string> => {
    if (!withReason) return {};
    const { problem } = pickReason(presets, String(data.get("reason") ?? ""), String(data.get("reasonText") ?? ""));
    return problem ? { reason: problem } : {};
  });

  useEffect(() => title.current?.focus(), []);

  const options = [...presets.map((reason) => ({ value: reason, label: reason })), { value: OTHER_REASON, label: "Lý do khác" }];
  return (
    <section id={id} aria-labelledby={headingId} className="w-full space-y-4 border-2 border-ink bg-card p-4">
      <p id={headingId} ref={title} tabIndex={-1} className="font-display text-[1.375rem] leading-tight font-bold text-ink">
        {heading}
      </p>
      {children}
      <form
        ref={form}
        action={formAction}
        onSubmit={onSubmit}
        onChange={(event) => {
          const target: EventTarget = event.target;
          if (target instanceof HTMLInputElement && target.name === "reason") setChoice(target.value);
        }}
        noValidate
        className="space-y-4"
      >
        {Object.entries(fields).map(([name, value]) => (
          <input key={name} type="hidden" name={name} value={value} />
        ))}
        <input type="hidden" name="key" value={key} />
        {withReason && (
          <>
            {/* With "Lý do khác" chosen the missing text is the problem: the error sits on the text box and focus goes there. */}
            <ChoiceGroup
              legend={legend}
              name="reason"
              type="radio"
              options={options}
              defaultValue={choice}
              error={choice === OTHER_REASON ? undefined : errors.reason}
            />
            {choice === OTHER_REASON && (
              <div className="space-y-1.5">
                <label htmlFor={textId} className="block text-[0.9375rem] font-semibold text-ink">
                  {textLabel}
                </label>
                <textarea
                  id={textId}
                  name="reasonText"
                  rows={3}
                  maxLength={REASON_MAX}
                  aria-invalid={errors.reason ? true : undefined}
                  aria-describedby={errors.reason ? textErrorId : undefined}
                  className="block w-full min-w-0 rounded-md border border-input bg-card px-3.5 py-3 text-base leading-relaxed text-ink aria-invalid:border-2 aria-invalid:border-destructive"
                />
                {errors.reason && (
                  <p id={textErrorId} className="flex items-start gap-1.5 text-sm font-medium text-destructive">
                    <CircleAlert className="mt-px size-4 shrink-0" aria-hidden="true" />
                    {errors.reason}
                  </p>
                )}
              </div>
            )}
          </>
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
