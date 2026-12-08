import type { Option } from "@/lib/players/labels";
import { isUuid } from "@/lib/ids";

/*
 * Reporting abuse (plan F9). The web sends only what a reporter may set: what is reported, who it
 * is about, the reason, what happened and an optional reference (moderation.ReportRequest). Status,
 * assignee and decision belong to the server.
 */

export type ReportSubject = "USER" | "MATCH" | "MESSAGE";
export type ReportReason = "SPAM" | "FRAUD" | "HARASSMENT" | "FAKE_SKILL" | "NO_SHOW" | "OTHER";

export const DESCRIPTION_MAX = 1000;
export const EVIDENCE_MAX = 200;

/** Worded for the reporter: what they saw, not the moderation category. */
export const REPORT_REASONS: Option<ReportReason>[] = [
  { value: "HARASSMENT", label: "Quấy rối hoặc xúc phạm" },
  { value: "SPAM", label: "Spam hoặc quảng cáo" },
  { value: "FRAUD", label: "Lừa đảo hoặc gian lận tiền" },
  { value: "FAKE_SKILL", label: "Khai sai trình độ" },
  { value: "NO_SHOW", label: "Không đến mà không báo" },
  { value: "OTHER", label: "Lý do khác" },
];

const REASONS = new Set<string>(REPORT_REASONS.map((reason) => reason.value));
const SUBJECTS = new Set<string>(["USER", "MATCH", "MESSAGE"]);

export type ReportRequest = {
  subjectType: ReportSubject;
  subjectId: string;
  targetActorId?: string;
  reason: ReportReason;
  description: string;
  evidenceRef?: string;
};

type Read = { data: ReportRequest | null; errors: Record<string, string> };

/** The report form, checked the same way in the browser and in the Server Action. */
export function readReport(formData: FormData): Read {
  const text = (name: string) => {
    const value = formData.get(name);
    return typeof value === "string" ? value.trim() : "";
  };
  const errors: Record<string, string> = {};
  const subjectType = text("subjectType");
  const subjectId = text("subjectId");
  const target = text("targetActorId");
  const reason = text("reason");
  const description = text("description");
  const evidence = text("evidenceRef");

  if (!REASONS.has(reason)) errors.reason = "Chọn một lý do.";
  if (!description) errors.description = "Kể ngắn gọn chuyện đã xảy ra để Admin xem xét.";
  else if ([...description].length > DESCRIPTION_MAX) errors.description = "Tối đa 1.000 ký tự.";
  if ([...evidence].length > EVIDENCE_MAX) errors.evidenceRef = "Tối đa 200 ký tự.";
  // Hidden fields: wrong only if the page was tampered with or is stale.
  if (!SUBJECTS.has(subjectType) || !isUuid(subjectId) || (target && !isUuid(target))) {
    errors.form = "Không xác định được nội dung cần báo cáo. Tải lại trang rồi thử lại.";
  }
  if (Object.keys(errors).length > 0) return { data: null, errors };
  return {
    data: {
      subjectType: subjectType as ReportSubject,
      subjectId,
      ...(target && { targetActorId: target }),
      reason: reason as ReportReason,
      description,
      ...(evidence && { evidenceRef: evidence }),
    },
    errors,
  };
}
