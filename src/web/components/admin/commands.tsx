"use client";

import { TriangleAlert } from "lucide-react";
import { useState } from "react";
import {
  correctAttendance,
  correctReview,
  decideCase,
  hideVenue,
  reviewApplication,
  revokeOrganizer,
  setAccountState,
} from "@/app/(app)/admin/actions";
import { ChoiceGroup } from "@/components/form/choices";
import { ACCOUNT_STATE_CHOICES, ATTENDANCE_CORRECTIONS, DECISION_MAX, type AttendanceCorrection } from "@/lib/admin/commands";
import type { AccountState } from "@/lib/admin/labels";
import { REVIEW_TAGS, SCALE, SKILL_FEEDBACK, type ReviewTag, type SkillFeedback } from "@/lib/trust/review";
import { CommandPanel, type ReasonSpec } from "./command-panel";

/*
 * The Admin console's commands as panels (plan F10). Each says what will really happen, in the API's
 * terms, before the admin writes a reason and confirms. Nothing here is a modal.
 */

const AUDIT_REASON: ReasonSpec = {
  name: "rationale",
  label: "Lý do (ghi vào nhật ký quản trị)",
  hint: "Ghi đủ để người đọc nhật ký sau này hiểu vì sao. Lý do không hiện cho người chơi.",
};

const NOTE = "text-[0.9375rem] leading-relaxed text-pretty text-ink-muted";

/** Approve or reject a pending application; one panel at a time, so the other command steps aside. */
export function ApplicationDecision({ accountId, applicationId }: { accountId: string; applicationId: string }) {
  const [open, setOpen] = useState<"APPROVED" | "REJECTED" | null>(null);
  const fields = (decision: "APPROVED" | "REJECTED") => ({ accountId, applicationId, decision });
  return (
    <div className="flex flex-wrap items-start gap-3">
      {open !== "REJECTED" && (
        <CommandPanel
          label="Duyệt đơn"
          heading="Duyệt đơn tổ chức kèo này?"
          confirm="Xác nhận duyệt"
          pending="Đang duyệt…"
          action={reviewApplication}
          fields={fields("APPROVED")}
          reason={AUDIT_REASON}
          toggleVariant="court"
          onOpenChange={(next) => setOpen(next ? "APPROVED" : null)}
        >
          <p className={NOTE}>Người này tạo và đăng kèo được ngay. Hệ thống không gửi thông báo; họ thấy kết quả ở trang Tổ chức kèo.</p>
        </CommandPanel>
      )}
      {open !== "APPROVED" && (
        <CommandPanel
          label="Từ chối đơn"
          heading="Từ chối đơn tổ chức kèo này?"
          confirm="Xác nhận từ chối"
          pending="Đang từ chối…"
          action={reviewApplication}
          fields={fields("REJECTED")}
          reason={{
            ...AUDIT_REASON,
            label: "Lý do (người gửi đơn đọc được)",
            hint: "Người chơi thấy lý do này ở trang Tổ chức kèo và có thể gửi lại đơn.",
          }}
          onOpenChange={(next) => setOpen(next ? "REJECTED" : null)}
        >
          <p className={NOTE}>Người này chưa tạo kèo được. Họ gửi lại đơn được sau khi đọc lý do.</p>
        </CommandPanel>
      )}
    </div>
  );
}

export function RevokeOrganizer({ accountId }: { accountId: string }) {
  return (
    <CommandPanel
      label="Thu hồi quyền tổ chức"
      heading="Thu hồi quyền tổ chức kèo?"
      confirm="Xác nhận thu hồi"
      pending="Đang thu hồi…"
      action={revokeOrganizer}
      fields={{ accountId }}
      reason={AUDIT_REASON}
    >
      <p className={NOTE}>
        Người này không tạo hoặc đăng kèo mới được nữa. Các kèo đã đăng vẫn giữ nguyên; muốn tổ chức lại, họ gửi đơn mới.
      </p>
    </CommandPanel>
  );
}

export function StateChange({ accountId, current }: { accountId: string; current: AccountState }) {
  const options = ACCOUNT_STATE_CHOICES.filter((choice) => choice.value !== current);
  return (
    <CommandPanel
      label="Đổi trạng thái"
      heading="Đổi trạng thái tài khoản?"
      confirm="Xác nhận đổi trạng thái"
      pending="Đang đổi trạng thái…"
      action={setAccountState}
      fields={{ accountId }}
      reason={AUDIT_REASON}
      check={(data): Record<string, string> => (data.get("state") ? {} : { state: "Chọn trạng thái mới." })}
      extra={(errors) => <StateChoices options={options} error={errors.state} />}
    >
      <p className={NOTE}>Người chơi không nhận thông báo nào về việc này. Nếu cần, hãy liên hệ họ qua email.</p>
    </CommandPanel>
  );
}

/** The new state; choosing "Khóa" says plainly what it does before the admin confirms. */
function StateChoices({ options, error }: { options: typeof ACCOUNT_STATE_CHOICES; error?: string }) {
  const [chosen, setChosen] = useState<string | null>(null);
  return (
    <div className="space-y-3" onChange={(event) => setChosen((event.target as HTMLInputElement).value)}>
      <ChoiceGroup legend="Trạng thái mới" name="state" type="radio" options={options} defaultValue={null} error={error} />
      {chosen === "SUSPENDED" && (
        <p className="flex gap-2.5 border-2 border-destructive bg-card p-3 text-[0.9375rem] leading-relaxed text-ink">
          <TriangleAlert className="mt-0.5 size-5 shrink-0 text-destructive" aria-hidden="true" />
          <span>Người này bị đăng xuất ngay trên mọi thiết bị và không đăng nhập lại được cho tới khi một Admin mở khóa.</span>
        </p>
      )}
    </div>
  );
}

/**
 * `correctable`: the case is about attendance or a review. The admin may keep it open to correct the record,
 * and the correction closes it. Anything else has nothing left to do after the decision, so it closes at once:
 * a case left "Đã quyết định" with nothing to correct could never be closed.
 */
export function CaseDecision({ caseId, correctable }: { caseId: string; correctable: boolean }) {
  return (
    <CommandPanel
      label="Ghi quyết định"
      heading="Ghi quyết định cho báo cáo này?"
      confirm="Xác nhận quyết định"
      pending="Đang ghi quyết định…"
      action={decideCase}
      fields={correctable ? { caseId } : { caseId, resolved: "on" }}
      toggleVariant="court"
      reason={{
        name: "decision",
        label: "Quyết định",
        hint: "Người báo cáo và người bị báo cáo đều đọc được câu này, và có 7 ngày để kháng nghị.",
        max: DECISION_MAX,
        missing: "Ghi quyết định: cả hai bên sẽ đọc nó.",
      }}
      extra={
        correctable
          ? () => (
              <label className="flex min-h-12 cursor-pointer items-start gap-3 border border-input bg-card px-3.5 py-3 text-ink hover:border-ink-muted has-[:checked]:border-court has-[:checked]:outline-1 has-[:checked]:-outline-offset-2 has-[:checked]:outline-court">
                <input
                  type="checkbox"
                  name="resolved"
                  aria-describedby={`${caseId}-resolved`}
                  className="mt-0.5 size-5 shrink-0 accent-court"
                />
                <span className="min-w-0">
                  <span className="block leading-snug font-semibold">Đóng báo cáo sau quyết định này</span>
                  <span id={`${caseId}-resolved`} className="mt-0.5 block text-sm leading-snug text-ink-muted">
                    Để trống nếu còn phải sửa dữ liệu. Sửa xong thì báo cáo tự đóng.
                  </span>
                </span>
              </label>
            )
          : undefined
      }
    >
      <p className={NOTE}>
        {correctable ? "" : "Báo cáo đóng ngay khi ghi quyết định. "}
        Hai bên được báo là Admin đã xử lý, không kèm nội dung; họ đọc quyết định ở mục Báo cáo của tôi.
      </p>
    </CommandPanel>
  );
}

export function AttendanceFix({ caseId, subjectId, current }: { caseId: string; subjectId: string; current: AttendanceCorrection | null }) {
  return (
    <CommandPanel
      label="Sửa điểm danh"
      heading="Sửa điểm danh của buổi này?"
      confirm="Xác nhận sửa điểm danh"
      pending="Đang sửa…"
      action={correctAttendance}
      fields={{ caseId, subjectId }}
      reason={AUDIT_REASON}
      check={(data): Record<string, string> => (data.get("status") ? {} : { status: "Chọn điểm danh đúng." })}
      extra={(errors) => (
        <ChoiceGroup
          legend="Điểm danh đúng"
          name="status"
          type="radio"
          options={ATTENDANCE_CORRECTIONS}
          defaultValue={current}
          error={errors.status}
          columns={3}
        />
      )}
    >
      <p className={NOTE}>Độ tin cậy và số kèo đã chơi của người chơi được tính lại. Báo cáo được đóng sau khi sửa.</p>
    </CommandPanel>
  );
}

export function ReviewFix({
  caseId,
  subjectId,
  current,
}: {
  caseId: string;
  subjectId: string;
  current: { matchQuality: number; hostRating: number; skillFeedback: SkillFeedback; tags: ReviewTag[] };
}) {
  return (
    <CommandPanel
      label="Sửa đánh giá"
      heading="Sửa đánh giá này?"
      confirm="Xác nhận sửa đánh giá"
      pending="Đang sửa…"
      action={correctReview}
      fields={{ caseId, subjectId }}
      reason={AUDIT_REASON}
      extra={(errors) => (
        <div className="space-y-5">
          <ChoiceGroup
            legend="Trình độ so với hồ sơ"
            name="skillFeedback"
            type="radio"
            options={SKILL_FEEDBACK}
            defaultValue={current.skillFeedback}
            error={errors.skillFeedback}
            columns={3}
          />
          <ChoiceGroup
            legend="Điều người đánh giá thấy"
            name="tags"
            type="checkbox"
            options={REVIEW_TAGS}
            defaultValue={current.tags}
            error={errors.tags}
            columns={2}
          />
          <ChoiceGroup
            legend="Chất lượng kèo"
            name="matchQuality"
            type="radio"
            options={SCALE}
            defaultValue={String(current.matchQuality)}
            error={errors.matchQuality}
            columns={3}
          />
          <ChoiceGroup
            legend="Đánh giá Host"
            name="hostRating"
            type="radio"
            options={SCALE}
            defaultValue={String(current.hostRating)}
            error={errors.hostRating}
            columns={3}
          />
        </div>
      )}
    >
      <p className={NOTE}>Các ô đang là giá trị đã lưu. Báo cáo được đóng sau khi sửa.</p>
    </CommandPanel>
  );
}

export function HideVenue({ venueId }: { venueId: string }) {
  return (
    <CommandPanel
      label="Ẩn sân"
      heading="Ẩn sân này khỏi trang Sân?"
      confirm="Xác nhận ẩn sân"
      pending="Đang ẩn…"
      action={hideVenue}
      fields={{ venueId }}
      reason={null}
    >
      <p className={NOTE}>
        Người chơi không tìm thấy sân này nữa và Host không tạo kèo mới ở đây. Các kèo đã tạo vẫn giữ nguyên. Đăng lại được bất cứ lúc nào.
      </p>
    </CommandPanel>
  );
}
