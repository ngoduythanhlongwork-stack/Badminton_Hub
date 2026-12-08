"use client";

import { Check, LoaderCircle, Send } from "lucide-react";
import { useActionState, useId, useRef, useState } from "react";
import { decideParticipant, publishMatch } from "@/app/(app)/matches/hosting-actions";
import { FormAlert } from "@/components/form/form-message";
import { ReasonToggle } from "@/components/host/reason-panel";
import { useErrorFocus } from "@/components/form/use-error-focus";
import { Button } from "@/components/ui/button";
import type { FormState } from "@/lib/actions/form";
import { useIdempotencyKey } from "@/lib/actions/idempotency";
import { REJECT_REASONS } from "@/lib/matches/authoring";

/*
 * One-press Host commands (plan F7). The button locks and says what it is doing while the request is
 * out; the result is the page the action redirects to, read again from the API.
 */

export function ApproveButton({ matchId, participationId, name }: { matchId: string; participationId: string; name: string }) {
  const { key } = useIdempotencyKey();
  const [state, formAction, pending] = useActionState<FormState, FormData>(decideParticipant, null);
  const form = useRef<HTMLFormElement>(null);
  const alert = useErrorFocus(state, form);
  const status = useId();
  return (
    <form ref={form} action={formAction} className="contents">
      <input type="hidden" name="matchId" value={matchId} />
      <input type="hidden" name="participationId" value={participationId} />
      <input type="hidden" name="decision" value="approve" />
      <input type="hidden" name="key" value={key} />
      {state && !state.ok && (
        <FormAlert ref={alert} className="w-full">
          <p>{state.message}</p>
        </FormAlert>
      )}
      <Button
        type="submit"
        variant="court"
        size="sm"
        disabled={pending}
        aria-describedby={pending ? status : undefined}
        className="max-sm:w-full"
      >
        {pending ? <LoaderCircle className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <Check aria-hidden="true" />}
        {pending ? "Đang duyệt…" : "Duyệt"}
        <span className="sr-only"> {name}</span>
      </Button>
      <p id={status} role="status" className="sr-only">
        {pending ? `Đang nhận ${name} vào kèo.` : ""}
      </p>
    </form>
  );
}

/**
 * A request's two answers. While the Host writes why they are turning the player away, "Duyệt" steps
 * aside: one stray tap must not accept the person being rejected (critique F1).
 */
export function RequestActions({
  matchId,
  participationId,
  name,
  canApprove,
}: {
  matchId: string;
  participationId: string;
  name: string;
  /** False when the match is full: the Host raises capacity first. */
  canApprove: boolean;
}) {
  const [rejecting, setRejecting] = useState(false);
  return (
    <>
      {canApprove && !rejecting && <ApproveButton matchId={matchId} participationId={participationId} name={name} />}
      <ReasonToggle
        label="Từ chối"
        who={name}
        heading={`Từ chối ${name}?`}
        legend="Lý do từ chối"
        presets={REJECT_REASONS}
        confirm="Xác nhận từ chối"
        pending="Đang từ chối…"
        dismiss="Thôi"
        action={decideParticipant}
        fields={{ matchId, participationId, decision: "reject" }}
        onOpenChange={setRejecting}
      >
        <p className="text-[0.9375rem] text-ink">Người chơi sẽ đọc lý do này ở trang kèo.</p>
      </ReasonToggle>
    </>
  );
}

/** Publishing makes the draft public: the one primary action on a draft's page. */
export function PublishButton({ matchId }: { matchId: string }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(publishMatch, null);
  const form = useRef<HTMLFormElement>(null);
  const alert = useErrorFocus(state, form);
  return (
    <form ref={form} action={formAction} className="space-y-3">
      <input type="hidden" name="matchId" value={matchId} />
      {state && !state.ok && (
        <FormAlert ref={alert}>
          <p>{state.message}</p>
          <p>Kiểm tra giờ bắt đầu còn ở phía trước và sân vẫn còn trên Badminton Hub, rồi sửa nháp nếu cần.</p>
        </FormAlert>
      )}
      <Button type="submit" disabled={pending} className="max-sm:w-full sm:min-w-48">
        {pending ? <LoaderCircle className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <Send aria-hidden="true" />}
        {pending ? "Đang đăng…" : "Đăng kèo"}
      </Button>
      <p role="status" className="sr-only">
        {pending ? "Đang đăng kèo." : ""}
      </p>
    </form>
  );
}
