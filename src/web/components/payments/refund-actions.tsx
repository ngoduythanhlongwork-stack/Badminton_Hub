"use client";

import { LoaderCircle } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { confirmRefund, disputeRefund, reportRefundSent } from "@/app/(app)/payments/actions";
import { TextField } from "@/components/form/fields";
import { FormAlert } from "@/components/form/form-message";
import { useCheckedAction } from "@/components/form/use-checked-action";
import { ReasonToggle } from "@/components/host/reason-panel";
import { Button } from "@/components/ui/button";
import { useIdempotencyKey } from "@/lib/actions/idempotency";
import { DISPUTE_REASONS, REFERENCE_MAX, readRefundSent } from "@/lib/payments/payments";

/*
 * Refund steps (plan F8). The Host sends the money back outside Badminton Hub and says so with the
 * bank's reference; the player then says it arrived, or that it did not and why. As with transfers,
 * each side only makes a claim the other answers.
 */

/** The Host's "Báo đã hoàn": the amount is fixed (the refund's own), so only the reference and time are asked. */
export function RefundSentForm({
  refundId,
  amount,
  amountMinor,
  name,
  timeZone,
  now,
  paidWith,
}: {
  refundId: string;
  /** "30.000 ₫", already formatted. */
  amount: string;
  amountMinor: number;
  name: string;
  timeZone: string;
  /** The server's now in the venue's clock, for the time field. */
  now: string;
  /** The references of the player's transfers the Host confirmed: where to find the account to send back to. */
  paidWith: string[];
}) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const headingId = useId();
  const toggle = useRef<HTMLButtonElement>(null);
  const title = useRef<HTMLParagraphElement>(null);
  const opened = useRef(false);
  const { key } = useIdempotencyKey();
  const { failure, pending, errors, form, alert, onSubmit, formAction } = useCheckedAction(
    reportRefundSent,
    (data) => readRefundSent(data, amountMinor, timeZone, new Date()).errors,
  );

  useEffect(() => {
    if (open) title.current?.focus();
    else if (opened.current) toggle.current?.focus();
    opened.current = open;
  }, [open]);

  if (!open) {
    return (
      <Button ref={toggle} size="sm" aria-expanded={false} aria-controls={panelId} onClick={() => setOpen(true)} className="max-sm:w-full">
        Báo đã hoàn
        <span className="sr-only"> cho {name}</span>
      </Button>
    );
  }
  return (
    <section id={panelId} aria-labelledby={headingId} className="w-full space-y-4 border-2 border-ink bg-card p-4">
      <p id={headingId} ref={title} tabIndex={-1} className="font-display text-[1.375rem] leading-tight font-bold text-ink">
        Đã chuyển {amount} cho {name}?
      </p>
      <p className="text-[0.9375rem] leading-relaxed text-pretty text-ink">
        Chuyển đủ {amount} trước, rồi ghi mã giao dịch để {name} đối chiếu. Người chơi sẽ xác nhận đã nhận hoặc báo chưa nhận được.
      </p>
      <p className="text-[0.9375rem] leading-relaxed text-pretty text-ink-muted">
        Badminton Hub không có số tài khoản của người chơi.{" "}
        {paidWith.length > 0
          ? `Chuyển lại vào tài khoản ${name} đã dùng để chuyển cho bạn (tìm trong lịch sử ngân hàng theo mã ${paidWith.join(", ")}), hoặc hỏi người chơi.`
          : `Hỏi ${name} số tài khoản nhận lại.`}
      </p>
      <form ref={form} action={formAction} onSubmit={onSubmit} noValidate className="space-y-4">
        <input type="hidden" name="refundId" value={refundId} />
        <input type="hidden" name="key" value={key} />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Mã giao dịch"
            name="reference"
            autoComplete="off"
            spellCheck={false}
            maxLength={REFERENCE_MAX}
            hint="Mã trên biên lai ngân hàng của bạn."
            error={errors.reference}
          />
          <TextField label="Giờ chuyển" name="sentAt" type="datetime-local" defaultValue={now} error={errors.sentAt} />
        </div>
        {failure && !failure.fieldErrors && (
          <FormAlert ref={alert}>
            <p>{failure.message}</p>
          </FormAlert>
        )}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <Button type="submit" disabled={pending} size="sm" className="max-sm:w-full">
            {pending && <LoaderCircle className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}
            {pending ? "Đang gửi…" : "Xác nhận đã hoàn"}
          </Button>
          <Button type="button" variant="link" size="inline" disabled={pending} onClick={() => setOpen(false)} className="min-h-11">
            Thôi
          </Button>
        </div>
        <p role="status" className="sr-only">
          {pending ? "Đang gửi." : ""}
        </p>
      </form>
    </section>
  );
}

/**
 * The player's answer once the Host reported the refund sent: it arrived, or it did not and why. The
 * API cannot undo either, so both open a panel first (critique F8, P0), and while one is open the
 * other steps aside. Badminton Hub only records a "not received": it does not settle it.
 */
export function RefundAnswer({ refundId, amount, match }: { refundId: string; amount: string; match: string }) {
  const [open, setOpen] = useState<"confirm" | "dispute" | null>(null);
  return (
    <div className="flex w-full flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-start">
      {open !== "dispute" && (
        <ReasonToggle
          label="Đã nhận được tiền"
          who={match}
          heading={`Đã thấy ${amount} trong tài khoản?`}
          legend=""
          presets={[]}
          confirm="Xác nhận đã nhận lại"
          pending="Đang xác nhận…"
          dismiss="Thôi"
          action={confirmRefund}
          fields={{ refundId }}
          withReason={false}
          onOpenChange={(next) => setOpen(next ? "confirm" : null)}
        >
          <p className="text-[0.9375rem] leading-relaxed text-pretty text-ink">
            Chỉ xác nhận khi tiền đã vào tài khoản của bạn. Sau khi xác nhận, khoản hoàn này đóng lại và không sửa được.
          </p>
        </ReasonToggle>
      )}
      {open !== "confirm" && (
        <ReasonToggle
          label="Chưa nhận được"
          who={match}
          heading={`Chưa nhận được ${amount}?`}
          legend="Lý do"
          presets={DISPUTE_REASONS}
          confirm="Báo chưa nhận được"
          pending="Đang gửi…"
          dismiss="Thôi"
          action={disputeRefund}
          fields={{ refundId }}
          textLabel="Lý do gửi Host"
          onOpenChange={(next) => setOpen(next ? "dispute" : null)}
        >
          <p className="text-[0.9375rem] leading-relaxed text-pretty text-ink">
            Kiểm tra lại tài khoản trước khi gửi. Host sẽ thấy bạn báo chưa nhận được, kèm lý do. Badminton Hub chỉ ghi lại việc này, không
            xử lý thay: hãy liên hệ Host để đối chiếu giao dịch.
          </p>
        </ReasonToggle>
      )}
    </div>
  );
}
