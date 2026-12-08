"use client";

import { LoaderCircle } from "lucide-react";
import { useActionState, useRef } from "react";
import { blockPlayer, unblockPlayer } from "@/app/(app)/trust/actions";
import { FormAlert } from "@/components/form/form-message";
import { useErrorFocus } from "@/components/form/use-error-focus";
import { ReasonToggle } from "@/components/host/reason-panel";
import { Button } from "@/components/ui/button";
import type { FormState } from "@/lib/actions/form";

/*
 * "Chặn" on a profile (plan F9). Blocking goes through a panel that says what it does and what it does
 * not, in the API's terms; undoing it is one press, because nothing is lost by undoing.
 */
export function BlockControls({ accountId, name, blocked }: { accountId: string; name: string; blocked: boolean }) {
  if (blocked) return <UnblockButton accountId={accountId} name={name} />;
  return (
    <ReasonToggle
      label="Chặn"
      heading={`Chặn ${name}?`}
      legend=""
      presets={[]}
      confirm="Xác nhận chặn"
      pending="Đang chặn…"
      dismiss="Thôi"
      action={blockPlayer}
      fields={{ accountId }}
      withReason={false}
    >
      <ul className="list-disc space-y-1.5 pl-5 text-[0.9375rem] leading-relaxed text-pretty text-ink">
        <li>Bạn không tham gia được kèo người này tổ chức, và họ không tham gia được kèo bạn tổ chức.</li>
        <li>Kèo của họ không còn trong “Gợi ý cho bạn”.</li>
        <li>Họ không được báo là bạn đã chặn. Kèo của họ vẫn có thể hiện khi bạn tìm kèo, và phòng chat của kèo đã chơi chung vẫn mở.</li>
      </ul>
    </ReasonToggle>
  );
}

function UnblockButton({ accountId, name }: { accountId: string; name: string }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(unblockPlayer, null);
  const form = useRef<HTMLFormElement>(null);
  const alert = useErrorFocus(state, form);
  return (
    <form ref={form} action={formAction} className="w-full space-y-3 border border-border bg-card p-4">
      <input type="hidden" name="accountId" value={accountId} />
      <p className="text-[0.9375rem] leading-relaxed text-ink">
        Bạn đang chặn {name}: hai bạn không tham gia được kèo của nhau và kèo của {name} không có trong “Gợi ý cho bạn”.
      </p>
      {state && !state.ok && (
        <FormAlert ref={alert}>
          <p>{state.message}</p>
        </FormAlert>
      )}
      <Button type="submit" variant="outline" size="sm" disabled={pending} className="max-sm:w-full">
        {pending && <LoaderCircle className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}
        {pending ? "Đang bỏ chặn…" : "Bỏ chặn"}
      </Button>
      <p role="status" className="sr-only">
        {pending ? `Đang bỏ chặn ${name}.` : ""}
      </p>
    </form>
  );
}
