"use client";

import { Flag, LoaderCircle } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { reportAbuse } from "@/app/(app)/trust/actions";
import { ChoiceGroup } from "@/components/form/choices";
import { TextAreaField, TextField } from "@/components/form/fields";
import { FormAlert, FormStatus } from "@/components/form/form-message";
import { useCheckedAction } from "@/components/form/use-checked-action";
import { Button } from "@/components/ui/button";
import { DESCRIPTION_MAX, EVIDENCE_MAX, readReport, REPORT_REASONS, type ReportSubject } from "@/lib/trust/report";
import { cn } from "@/lib/utils";

/*
 * "Báo cáo" (plan F9), the same on a message, a profile and a match: an inline panel under what it
 * is about, never a modal (as F6 and F7). It asks for a reason and what happened, the two things an
 * Admin needs, and an optional reference. Once the API has the report the panel gives way to a status
 * line that takes focus; nothing is promised about the outcome, because the reporter is not told it.
 */
export function ReportToggle({
  subjectType,
  subjectId,
  targetActorId,
  heading,
  who,
  quiet = false,
}: {
  subjectType: ReportSubject;
  subjectId: string;
  targetActorId?: string;
  /** "Báo cáo tin nhắn này?": names what is being reported. */
  heading: string;
  /** Read after "Báo cáo" by screen readers, since every message has the same button. */
  who?: string;
  /** A text button (beside each message) instead of an outline one. */
  quiet?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [sent, setSent] = useState(false);
  const panelId = useId();
  const toggle = useRef<HTMLButtonElement>(null);
  const done = useRef<HTMLDivElement>(null);
  const opened = useRef(false);

  useEffect(() => {
    if (sent) done.current?.focus();
    else if (!open && opened.current) toggle.current?.focus();
    opened.current = open;
  }, [open, sent]);

  if (sent) {
    return (
      <FormStatus
        ref={done}
        className="w-full focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
      >
        <p>Đã gửi báo cáo. Admin sẽ xem xét. Người bị báo cáo không được thông báo, và bạn cũng không nhận thông báo về kết quả.</p>
      </FormStatus>
    );
  }
  if (!open) {
    return (
      <Button
        ref={toggle}
        variant={quiet ? "link" : "outline"}
        size={quiet ? "inline" : "sm"}
        aria-expanded={false}
        aria-controls={panelId}
        onClick={() => setOpen(true)}
        className={cn(quiet ? "min-h-11 text-ink-muted hover:text-ink" : "max-sm:w-full")}
      >
        <Flag aria-hidden="true" />
        Báo cáo
        {who && <span className="sr-only"> {who}</span>}
      </Button>
    );
  }
  return (
    <ReportForm
      id={panelId}
      heading={heading}
      fields={{ subjectType, subjectId, ...(targetActorId && { targetActorId }) }}
      onClose={() => setOpen(false)}
      onSent={() => setSent(true)}
    />
  );
}

function ReportForm({
  id,
  heading,
  fields,
  onClose,
  onSent,
}: {
  id: string;
  heading: string;
  fields: Record<string, string>;
  onClose: () => void;
  onSent: () => void;
}) {
  const headingId = useId();
  const title = useRef<HTMLParagraphElement>(null);
  const { state, failure, pending, errors, form, alert, onSubmit, formAction } = useCheckedAction(reportAbuse, (data) => {
    const { errors: found } = readReport(data);
    delete found.form;
    return found;
  });

  useEffect(() => title.current?.focus(), []);
  useEffect(() => {
    if (state?.ok) onSent();
  }, [state, onSent]);

  return (
    <section id={id} data-report-panel aria-labelledby={headingId} className="w-full space-y-4 border-2 border-ink bg-card p-4">
      <p id={headingId} ref={title} tabIndex={-1} className="font-display text-[1.375rem] leading-tight font-bold text-ink">
        {heading}
      </p>
      <p className="text-[0.9375rem] leading-relaxed text-pretty text-ink">
        Báo cáo đến Admin của Badminton Hub, không đến người bị báo cáo. Nếu chỉ không muốn gặp người này nữa, bạn có thể chặn họ ở trang hồ
        sơ.
      </p>
      <form ref={form} action={formAction} onSubmit={onSubmit} noValidate className="space-y-4">
        {Object.entries(fields).map(([name, value]) => (
          <input key={name} type="hidden" name={name} value={value} />
        ))}
        <ChoiceGroup
          legend="Lý do"
          name="reason"
          type="radio"
          options={REPORT_REASONS}
          defaultValue={null}
          error={errors.reason}
          columns={2}
        />
        <TextAreaField
          label="Chuyện gì đã xảy ra"
          name="description"
          rows={3}
          maxLength={DESCRIPTION_MAX}
          hint="Kể ngắn gọn: lúc nào, ở kèo nào, người đó đã làm gì."
          error={errors.description}
        />
        <TextField
          label="Mã tham chiếu (nếu có)"
          name="evidenceRef"
          autoComplete="off"
          maxLength={EVIDENCE_MAX}
          hint="Ví dụ mã giao dịch ngân hàng, nếu chuyện liên quan đến tiền."
          error={errors.evidenceRef}
        />
        {failure && !failure.fieldErrors && (
          <FormAlert ref={alert}>
            <p>{failure.message}</p>
          </FormAlert>
        )}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <Button type="submit" variant="outline" size="sm" disabled={pending} className="max-sm:w-full">
            {pending && <LoaderCircle className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}
            {pending ? "Đang gửi…" : "Gửi báo cáo"}
          </Button>
          <Button type="button" variant="link" size="inline" disabled={pending} onClick={onClose} className="min-h-11">
            Thôi
          </Button>
        </div>
        <p role="status" className="sr-only">
          {pending ? "Đang gửi báo cáo." : ""}
        </p>
      </form>
    </section>
  );
}
