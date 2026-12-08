"use client";

import { LoaderCircle } from "lucide-react";
import { useId } from "react";
import { reportTransfer } from "@/app/(app)/payments/actions";
import { TextField } from "@/components/form/fields";
import { FormAlert } from "@/components/form/form-message";
import { useCheckedAction } from "@/components/form/use-checked-action";
import { AmountField } from "@/components/payments/amount-field";
import { Button } from "@/components/ui/button";
import { useIdempotencyKey } from "@/lib/actions/idempotency";
import { REFERENCE_MAX, readTransferReport } from "@/lib/payments/payments";

/**
 * "Báo đã chuyển" for one amount (plan F8): after the player has sent the money from their bank, they
 * say how much, the bank's reference and when. The amount starts at what is still owed and the time at
 * "now" in the venue's clock, so the usual report is one field. One key per form: a double click or a
 * retry replays the same report (TC3).
 */
export function TransferForm({
  participationId,
  obligationId,
  left,
  timeZone,
  now,
  again,
  label,
  currency,
}: {
  participationId: string;
  obligationId: string;
  /** What is still owed on this amount, in minor units. */
  left: number;
  timeZone: string;
  /** "2026-12-08T19:05": the server's now in the venue's clock, so server and browser render the same field. */
  now: string;
  /** The Host could not find an earlier report: the button says this one is a new report. */
  again: boolean;
  /** "Tiền cọc" or "Tiền phí": names the form, two of which can share a page. */
  label: string;
  currency: string;
}) {
  const { key } = useIdempotencyKey();
  const status = useId();
  const { failure, pending, errors, form, alert, onSubmit, formAction } = useCheckedAction(
    reportTransfer,
    (data) => readTransferReport(data, timeZone, new Date()).errors,
  );
  return (
    <form
      ref={form}
      action={formAction}
      onSubmit={onSubmit}
      noValidate
      aria-label={`Báo đã chuyển khoản ${label.toLocaleLowerCase("vi")}`}
      className="space-y-4"
    >
      <input type="hidden" name="participationId" value={participationId} />
      <input type="hidden" name="obligationId" value={obligationId} />
      <input type="hidden" name="key" value={key} />
      <TextField
        label="Mã giao dịch"
        name="reference"
        autoComplete="off"
        spellCheck={false}
        maxLength={REFERENCE_MAX}
        hint="Mã trên biên lai ngân hàng, hoặc nội dung bạn ghi khi chuyển. Host dùng nó để tìm khoản tiền."
        error={errors.reference}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <AmountField label="Số tiền đã chuyển" name="amount" defaultValue={left} currency={currency} error={errors.amount} />
        <TextField label="Giờ chuyển" name="claimedAt" type="datetime-local" defaultValue={now} error={errors.claimedAt} />
      </div>
      {failure && !failure.fieldErrors && (
        <FormAlert ref={alert}>
          <p>{failure.message}</p>
        </FormAlert>
      )}
      <Button type="submit" disabled={pending} aria-describedby={pending ? status : undefined} className="max-sm:w-full sm:min-w-48">
        {pending && <LoaderCircle className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}
        {pending ? "Đang gửi…" : again ? "Báo đã chuyển lại" : "Báo đã chuyển"}
      </Button>
      <p id={status} role="status" className="sr-only">
        {pending ? "Đang gửi báo chuyển khoản cho Host." : ""}
      </p>
    </form>
  );
}
