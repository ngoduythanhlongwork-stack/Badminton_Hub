"use client";

import { Check, LoaderCircle, TriangleAlert } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { acknowledgeTransfer, markTransferNotFound } from "@/app/(app)/payments/actions";
import { FormAlert } from "@/components/form/form-message";
import { useCheckedAction } from "@/components/form/use-checked-action";
import { ReasonToggle } from "@/components/host/reason-panel";
import { AmountField } from "@/components/payments/amount-field";
import { Button } from "@/components/ui/button";
import { useIdempotencyKey } from "@/lib/actions/idempotency";
import { formatMoney } from "@/lib/format/money";
import { NOT_FOUND_REASONS, readReceived } from "@/lib/payments/payments";

type Report = { id: string; amountMinor: number; currency: string };

/** Where the action sends the Host back, and what it needs to name the player there. */
type Context = { matchId: string; participationId: string; payerId: string; back: "manage" | "payments" };

/*
 * The Host's answer to one transfer report (plan F8), the same block on "Quản lý kèo" and on
 * /payments. Two answers, never one "đã thanh toán": money arrived (the Host confirms the amount they
 * actually see, the reported one filled in), or nothing arrived, with a reason the player reads. The
 * API cannot undo a receipt, so neither answer is one tap: each opens a panel under the report, and
 * while one is open the other steps aside (critique F8, P0).
 */
export function TransferConfirmation({
  report,
  name,
  context,
  warning,
}: {
  report: Report;
  name: string;
  context: Context;
  /** The player's place is no longer held: confirming now means money to send back. */
  warning?: string;
}) {
  const [open, setOpen] = useState<"received" | "notfound" | null>(null);
  const amount = formatMoney(report.amountMinor, report.currency);
  const fields = { reportId: report.id, ...context };
  return (
    <div className="w-full space-y-3">
      {warning && (
        <p className="flex gap-2.5 border-2 border-destructive bg-card p-3 text-[0.9375rem] leading-relaxed text-pretty text-ink">
          <TriangleAlert className="mt-0.5 size-5 shrink-0 text-destructive" aria-hidden="true" />
          <span>{warning}</span>
        </p>
      )}
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-start">
        {open !== "notfound" && (
          <Received
            report={report}
            name={name}
            amount={amount}
            fields={fields}
            onOpenChange={(next) => setOpen(next ? "received" : null)}
          />
        )}
        {open !== "received" && (
          <ReasonToggle
            label="Không thấy tiền"
            who={name}
            heading={`Không thấy khoản ${amount} của ${name}?`}
            legend="Lý do"
            presets={NOT_FOUND_REASONS}
            confirm="Xác nhận không thấy tiền"
            pending="Đang gửi…"
            dismiss="Thôi"
            action={markTransferNotFound}
            fields={fields}
            onOpenChange={(next) => setOpen(next ? "notfound" : null)}
          >
            <p className="text-[0.9375rem] leading-relaxed text-pretty text-ink">
              {name} sẽ đọc lý do này, kiểm tra lại rồi có thể báo chuyển lần nữa. Hạn giữ chỗ của người chơi (nếu có) không được kéo dài.
            </p>
          </ReasonToggle>
        )}
      </div>
    </div>
  );
}

/** "Đã nhận tiền": the amount the Host sees in their account, starting at the reported one. Less leaves the rest owed, more is refunded. */
function Received({
  report,
  name,
  amount,
  fields,
  onOpenChange,
}: {
  report: Report;
  name: string;
  amount: string;
  fields: Record<string, string>;
  onOpenChange: (open: boolean) => void;
}) {
  const [open, setOpenState] = useState(false);
  const setOpen = (next: boolean) => {
    setOpenState(next);
    onOpenChange(next);
  };
  const panelId = useId();
  const headingId = useId();
  const toggle = useRef<HTMLButtonElement>(null);
  const title = useRef<HTMLParagraphElement>(null);
  const opened = useRef(false);
  const { key } = useIdempotencyKey();
  const { failure, pending, errors, form, alert, onSubmit, formAction } = useCheckedAction(
    acknowledgeTransfer,
    (data) => readReceived(data).errors,
  );

  useEffect(() => {
    if (open) title.current?.focus();
    else if (opened.current) toggle.current?.focus();
    opened.current = open;
  }, [open]);

  if (!open) {
    return (
      <Button
        ref={toggle}
        variant="court"
        size="sm"
        aria-expanded={false}
        aria-controls={panelId}
        onClick={() => setOpen(true)}
        className="max-sm:w-full"
      >
        <Check aria-hidden="true" />
        Đã nhận tiền
        <span className="sr-only"> từ {name}</span>
      </Button>
    );
  }
  return (
    <section id={panelId} aria-labelledby={headingId} className="w-full space-y-4 border-2 border-ink bg-card p-4">
      <p id={headingId} ref={title} tabIndex={-1} className="font-display text-[1.375rem] leading-tight font-bold text-ink">
        Bạn đã nhận bao nhiêu từ {name}?
      </p>
      <p className="text-[0.9375rem] leading-relaxed text-pretty text-ink">
        {name} báo đã chuyển {amount}. Ghi đúng số tiền bạn thấy trong tài khoản: ít hơn thì người chơi thấy phần còn thiếu, nhiều hơn thì
        phần dư thành khoản bạn cần hoàn. Sau khi xác nhận không sửa được.
      </p>
      <form ref={form} action={formAction} onSubmit={onSubmit} noValidate className="space-y-4">
        {Object.entries(fields).map(([field, value]) => (
          <input key={field} type="hidden" name={field} value={value} />
        ))}
        <input type="hidden" name="key" value={key} />
        <div className="max-w-xs">
          <AmountField
            label="Số tiền đã nhận"
            name="amountReceived"
            defaultValue={report.amountMinor}
            currency={report.currency}
            error={errors.amountReceived}
          />
        </div>
        {failure && !failure.fieldErrors && (
          <FormAlert ref={alert}>
            <p>{failure.message}</p>
          </FormAlert>
        )}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <Button type="submit" variant="court" size="sm" disabled={pending} className="max-sm:w-full">
            {pending && <LoaderCircle className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}
            {pending ? "Đang ghi nhận…" : "Xác nhận đã nhận"}
          </Button>
          <Button type="button" variant="link" size="inline" disabled={pending} onClick={() => setOpen(false)} className="min-h-11">
            Thôi
          </Button>
        </div>
        <p role="status" className="sr-only">
          {pending ? "Đang ghi nhận." : ""}
        </p>
      </form>
    </section>
  );
}
