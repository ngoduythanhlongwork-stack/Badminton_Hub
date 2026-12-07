"use client";

import { applyToOrganize } from "@/app/(app)/profile/organizer/actions";
import { TextAreaField, TextField } from "@/components/form/fields";
import { FormAlert } from "@/components/form/form-message";
import { useCheckedAction } from "@/components/form/use-checked-action";
import { Button } from "@/components/ui/button";
import { APPLICATION_MAX, CONTACT_MAX, readApplication } from "@/lib/matches/authoring";

/**
 * The two questions an Admin reads before approving a Host (D-24). Checked here first, then by the API.
 * After a rejection the form starts from what the player sent last time, so "sửa lại" means editing it.
 */
export function OrganizerForm({ reason = "", contact = "" }: { reason?: string; contact?: string }) {
  const { failure, pending, errors, form, alert, onSubmit, formAction } = useCheckedAction(
    applyToOrganize,
    (data) => readApplication(data).errors,
  );
  return (
    <form ref={form} action={formAction} onSubmit={onSubmit} noValidate className="max-w-[36rem] space-y-5">
      {failure && !failure.fieldErrors && (
        <FormAlert ref={alert}>
          <p>{failure.message}</p>
        </FormAlert>
      )}
      <TextAreaField
        label="Vì sao bạn muốn tổ chức kèo"
        name="reason"
        defaultValue={reason}
        rows={4}
        maxLength={APPLICATION_MAX}
        hint="Bạn định tổ chức kèo ở đâu, khoảng mấy người, bao lâu một lần."
        error={errors.reason}
      />
      <TextField
        label="Cách Admin liên hệ với bạn"
        name="contact"
        defaultValue={contact}
        maxLength={CONTACT_MAX}
        autoComplete="tel"
        hint="Số điện thoại, Zalo hoặc email. Chỉ Admin thấy thông tin này."
        error={errors.contact}
      />
      <Button type="submit" disabled={pending} className="max-sm:w-full sm:min-w-48">
        {pending ? "Đang gửi đơn…" : "Gửi đơn"}
      </Button>
    </form>
  );
}
