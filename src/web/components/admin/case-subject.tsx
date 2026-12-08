import { EyeOff } from "lucide-react";
import type { ReactNode } from "react";
import { TextLink } from "@/components/form/text-link";
import type { CaseSubject } from "@/lib/admin/data";
import { formatStamp } from "@/lib/admin/labels";
import { formatMoney } from "@/lib/format/money";
import { MATCH_STATUS } from "@/lib/matches/labels";
import { PARTICIPATION_STATUS } from "@/lib/participations/join-state";
import { labelOf, labelsOf } from "@/lib/players/labels";
import { REVIEW_TAGS, SCALE, SKILL_FEEDBACK } from "@/lib/trust/review";
import { Facts } from "./queue";

const PAYMENT_RECORD = { OBLIGATION: "Khoản phải trả", TRANSFER_REPORT: "Báo chuyển khoản", REFUND: "Hoàn tiền" } as const;

/** Each payment record's own lifecycle, in the words the payment screens use. */
const PAYMENT_STATUS: Record<keyof typeof PAYMENT_RECORD, Record<string, string>> = {
  OBLIGATION: { OPEN: "Chưa trả", PARTIALLY_SATISFIED: "Đã trả một phần", SATISFIED: "Đã trả đủ", CANCELLED: "Đã hủy" },
  TRANSFER_REPORT: {
    SUBMITTED: "Chờ Host xác nhận",
    ACKNOWLEDGED: "Host đã nhận",
    NOT_FOUND: "Host chưa thấy khoản này",
    DISPUTED: "Đang đối chiếu",
  },
  REFUND: {
    DUE: "Chờ hoàn",
    OVERDUE: "Quá hạn hoàn",
    REPORTED_SENT: "Host báo đã gửi",
    CONFIRMED: "Người chơi đã nhận lại",
    DISPUTED: "Đang đối chiếu",
  },
};

function matchStatus(status: keyof typeof MATCH_STATUS | "DRAFT"): string {
  return status === "DRAFT" ? "Nháp" : MATCH_STATUS[status];
}

/*
 * What was reported, as the owning module reads it now (plan F10, "xem trước nội dung"), so the admin
 * decides on what was said or done rather than on the report's description alone. The API sends null
 * when the record is gone or could not be read; that is said plainly.
 */
export function CaseSubjectPreview({
  subject,
  subjectId,
  names,
}: {
  subject: CaseSubject | null;
  subjectId: string;
  names: Map<string, string>;
}) {
  const who = (id: string) => names.get(id) ?? "Không rõ";
  let body: ReactNode;
  if (!subject) {
    body = <p className="text-ink-muted">Không đọc được nội dung này: có thể nó đã bị xóa, hoặc người chơi chưa có hồ sơ công khai.</p>;
  } else if (subject.kind === "MESSAGE") {
    body = (
      <figure className="space-y-3">
        <figcaption className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-[0.9375rem]">
          <span className="font-semibold text-ink">{who(subject.senderId)}</span>
          <span className="text-ink-muted tabular-nums">{formatStamp(subject.createdAt)}</span>
          {subject.moderationState === "HIDDEN" && (
            <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
              <EyeOff className="size-4" aria-hidden="true" />
              Đã ẩn khỏi phòng chat
            </span>
          )}
        </figcaption>
        <blockquote className="border border-border bg-floor px-4 py-3 text-base leading-relaxed whitespace-pre-line [overflow-wrap:anywhere] text-ink">
          {subject.body}
        </blockquote>
        <TextLink href={`/matches/${subject.matchId}`}>Mở trang kèo</TextLink>
      </figure>
    );
  } else if (subject.kind === "MATCH") {
    body = (
      <div className="space-y-3">
        <Facts
          items={[
            { term: "Kèo", value: <span className="font-semibold">{subject.title}</span> },
            { term: "Bắt đầu", value: formatStamp(subject.startAt) },
            { term: "Sân", value: subject.venueName },
            { term: "Host", value: who(subject.hostId) },
            { term: "Trạng thái kèo", value: matchStatus(subject.status) },
          ]}
        />
        {subject.status !== "DRAFT" && <TextLink href={`/matches/${subjectId}`}>Mở trang kèo</TextLink>}
      </div>
    );
  } else if (subject.kind === "USER") {
    body = <p className="font-semibold text-ink">{subject.displayName}</p>;
  } else if (subject.kind === "REVIEW") {
    body = (
      <Facts
        items={[
          { term: "Người đánh giá", value: who(subject.reviewerId) },
          { term: "Người được đánh giá", value: who(subject.targetPlayerId) },
          { term: "Trình độ so với hồ sơ", value: labelOf(SKILL_FEEDBACK, subject.skillFeedback) },
          { term: "Điều người đánh giá thấy", value: labelsOf(REVIEW_TAGS, subject.tags) || "Không chọn" },
          { term: "Chất lượng kèo", value: labelOf(SCALE, String(subject.matchQuality) as "1") },
          { term: "Đánh giá Host", value: labelOf(SCALE, String(subject.hostRating) as "1") },
        ]}
      />
    );
  } else if (subject.kind === "ATTENDANCE") {
    body = (
      <div className="space-y-3">
        <Facts
          items={[
            { term: "Người chơi", value: who(subject.playerId) },
            { term: "Đang ghi", value: <span className="font-semibold">{PARTICIPATION_STATUS[subject.status]}</span> },
          ]}
        />
        <TextLink href={`/matches/${subject.matchId}`}>Mở trang kèo</TextLink>
      </div>
    );
  } else {
    body = (
      <div className="space-y-3">
        <Facts
          items={[
            { term: "Loại", value: PAYMENT_RECORD[subject.record] },
            {
              term: "Số tiền",
              value: (
                <span className="font-display text-[1.375rem] font-bold tabular-nums">
                  {formatMoney(subject.amountMinor, subject.currency)}
                </span>
              ),
            },
            { term: "Trạng thái", value: PAYMENT_STATUS[subject.record][subject.status] ?? "Không rõ" },
          ]}
        />
        <TextLink href={`/matches/${subject.matchId}`}>Mở trang kèo</TextLink>
      </div>
    );
  }
  return (
    <section aria-labelledby="subject-heading" className="space-y-4">
      <h2 id="subject-heading" className="font-display text-[1.875rem] leading-none font-bold text-ink">
        Nội dung bị báo cáo
      </h2>
      {body}
    </section>
  );
}

/** The account ids a subject mentions, so the page can name them in one batch. */
export function subjectPeople(subject: CaseSubject | null): string[] {
  if (!subject) return [];
  switch (subject.kind) {
    case "MESSAGE":
      return [subject.senderId];
    case "MATCH":
      return [subject.hostId];
    case "REVIEW":
      return [subject.reviewerId, subject.targetPlayerId];
    case "ATTENDANCE":
      return [subject.playerId];
    default:
      return [];
  }
}
