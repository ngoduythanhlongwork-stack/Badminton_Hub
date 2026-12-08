"use client";

import { LoaderCircle, UserCheck, UserX } from "lucide-react";
import { useActionState, useEffect, useRef, useState } from "react";
import { recordAttendance } from "@/app/(app)/matches/hosting-actions";
import { FormAlert } from "@/components/form/form-message";
import { useErrorFocus } from "@/components/form/use-error-focus";
import { Button } from "@/components/ui/button";
import type { FormState } from "@/lib/actions/form";
import { useIdempotencyKey } from "@/lib/actions/idempotency";
import { cn } from "@/lib/utils";

type Answer = "present" | "absent";

/*
 * The Host's two answers on a player's row (plan F9). Both stay on screen so a wrong tap is undone with
 * the other one; the current answer is the pressed one (present in court green, absent in ink). The
 * action does not redirect: the row re-renders in place and focus stays on the button. A recorded
 * answer renews the Idempotency-Key for the next one; a failed send keeps it, so a retry replays.
 */
export function AttendanceButtons({
  matchId,
  participationId,
  name,
  current,
}: {
  matchId: string;
  participationId: string;
  name: string;
  current: Answer | null;
}) {
  const { key, renew } = useIdempotencyKey();
  const [state, formAction, pending] = useActionState<FormState, FormData>(recordAttendance, null);
  const [sending, setSending] = useState<Answer | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const alert = useErrorFocus(state, form);
  useEffect(() => {
    if (state?.ok) renew();
  }, [state, renew]);

  const button = (answer: Answer) => {
    const label = answer === "present" ? "Có mặt" : "Vắng";
    const Icon = answer === "present" ? UserCheck : UserX;
    const busy = pending && sending === answer;
    return (
      <Button
        type="submit"
        name="attendance"
        value={answer}
        variant={current === answer && answer === "present" ? "court" : "outline"}
        size="sm"
        aria-pressed={current === answer}
        // aria-disabled, not disabled: a disabled button drops focus, and the Host keeps their place in the list.
        aria-disabled={pending}
        onClick={(event) => {
          if (pending) event.preventDefault();
          else setSending(answer);
        }}
        className={cn("flex-1 sm:flex-none", current === answer && answer === "absent" && "bg-ink text-card hover:not-disabled:bg-ink")}
      >
        {busy ? <LoaderCircle className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <Icon aria-hidden="true" />}
        {label}
        <span className="sr-only"> {name}</span>
      </Button>
    );
  };

  return (
    <form ref={form} action={formAction} className="flex w-full flex-col gap-2 sm:w-auto">
      <input type="hidden" name="matchId" value={matchId} />
      <input type="hidden" name="participationId" value={participationId} />
      <input type="hidden" name="key" value={key} />
      {state && !state.ok && (
        <FormAlert ref={alert}>
          <p>{state.message}</p>
        </FormAlert>
      )}
      <div className="flex gap-2">
        {button("present")}
        {button("absent")}
      </div>
      <p role="status" className="sr-only">
        {pending ? `Đang ghi điểm danh của ${name}.` : ""}
      </p>
    </form>
  );
}
