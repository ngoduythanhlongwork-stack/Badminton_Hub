"use client";

import { useActionState, useEffect, useRef } from "react";
import { setEmailReminders, unblock } from "@/app/(app)/settings/actions";
import { FormAlert, FormStatus } from "@/components/form/form-message";
import { Button } from "@/components/ui/button";
import type { FormState } from "@/lib/actions/form";
import { cn } from "@/lib/utils";

/** Moves focus to the confirmation or the error after the server answers, so the change is announced. */
function useAnswerFocus(state: FormState<unknown>) {
  const answer = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (state) answer.current?.focus();
  }, [state]);
  return answer;
}

/**
 * A switch that submits: the page shows the server's saved value (no optimistic flip), and the
 * button names the change it will make.
 */
export function EmailRemindersForm({ enabled }: { enabled: boolean }) {
  const [state, action, pending] = useActionState(setEmailReminders, null);
  const answer = useAnswerFocus(state);
  return (
    <form action={action} className="space-y-4">
      <div className="flex items-start justify-between gap-4 border border-border bg-card p-4 sm:p-5">
        <div className="min-w-0 space-y-1">
          <p id="reminders-label" className="font-semibold text-ink">
            Nhắc lịch kèo qua email
          </p>
          <p id="reminders-help" className="text-[0.9375rem] leading-relaxed text-ink-muted">
            Email nhắc 24 giờ và 2 giờ trước kèo bạn đã được xác nhận tham gia. Thông báo trong ứng dụng vẫn hiện dù bạn tắt email.
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-center gap-1.5">
          <button
            type="submit"
            name="emailReminders"
            value={enabled ? "off" : "on"}
            role="switch"
            aria-checked={enabled}
            aria-labelledby="reminders-label"
            aria-describedby="reminders-help"
            disabled={pending}
            className={cn(
              // The hit area reaches 72×48 past the painted 56×32 switch.
              "relative mt-0.5 inline-flex h-8 w-14 shrink-0 items-center border-2 transition-colors before:absolute before:-inset-x-2 before:-inset-y-2 before:content-[''] disabled:opacity-60",
              enabled ? "border-court bg-court" : "border-ink-muted bg-card",
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                "block size-5 transition-transform duration-150",
                enabled ? "translate-x-7 bg-court-ink" : "translate-x-1 bg-ink-muted",
              )}
            />
          </button>
          {/* The switch's state in words for sighted users; screen readers get it from aria-checked. */}
          <span className="text-sm font-medium text-ink-muted" aria-hidden="true">
            {pending ? "Đang lưu…" : enabled ? "Bật" : "Tắt"}
          </span>
        </div>
      </div>
      {state?.ok && (
        <FormStatus ref={answer}>
          <p>{state.data.emailReminders ? "Đã bật nhắc lịch qua email." : "Đã tắt nhắc lịch qua email."}</p>
        </FormStatus>
      )}
      {state && !state.ok && (
        <FormAlert ref={answer}>
          <p>{state.message}</p>
        </FormAlert>
      )}
    </form>
  );
}

export function UnblockForm({ accountId, name }: { accountId: string; name: string }) {
  const [state, action, pending] = useActionState(unblock, null);
  const answer = useAnswerFocus(state);
  return (
    <form action={action} className="shrink-0">
      <input type="hidden" name="accountId" value={accountId} />
      <Button type="submit" variant="outline" size="sm" disabled={pending}>
        {pending ? "Đang bỏ chặn…" : "Bỏ chặn"}
        <span className="sr-only"> {name}</span>
      </Button>
      {state && !state.ok && (
        <FormAlert ref={answer} className="mt-3">
          <p>{state.message}</p>
        </FormAlert>
      )}
    </form>
  );
}
