import type { components } from "@/lib/api/schema";
import { REPORT_REASONS } from "@/lib/trust/report";

/*
 * Words for the Admin console and "Báo cáo của tôi" (plan F10). Statuses are said the way the API
 * means them, not softened: "Đã quyết định" is a case that stays open to a correction, "Đã đóng" one
 * that is finished. Times are Vietnam's: the console's admins and the pilot's venues are all in it.
 */

type Schemas = components["schemas"];
export type ApplicationStatus = Schemas["OrganizerApplication"]["status"];
export type CaseStatus = Schemas["ModerationCase"]["status"];
export type CaseSubjectType = Schemas["ModerationCase"]["subjectType"];
export type CaseReason = Schemas["ModerationCase"]["reason"];
export type AccountState = Schemas["AccountState"];
export type VenueStatus = Schemas["VenueStatus"];

export type Filter<T extends string> = { value: T | ""; label: string };

export const APPLICATION_STATUS: Record<ApplicationStatus, string> = {
  PENDING: "Chờ duyệt",
  APPROVED: "Đã duyệt",
  REJECTED: "Từ chối",
  REVOKED: "Đã thu hồi",
};

export const APPLICATION_FILTERS: Filter<ApplicationStatus>[] = [
  { value: "PENDING", label: "Chờ duyệt" },
  { value: "APPROVED", label: "Đã duyệt" },
  { value: "REJECTED", label: "Từ chối" },
  { value: "REVOKED", label: "Đã thu hồi" },
  { value: "", label: "Tất cả" },
];

export const CASE_STATUS: Record<CaseStatus, string> = {
  SUBMITTED: "Mới",
  IN_REVIEW: "Đang xử lý",
  DECIDED: "Đã quyết định",
  RESOLVED: "Đã đóng",
  REOPENED: "Mở lại",
};

/** Work first: new and reopened cases are what an admin opens the queue for. */
export const CASE_FILTERS: Filter<CaseStatus>[] = [
  { value: "SUBMITTED", label: "Mới" },
  { value: "REOPENED", label: "Mở lại" },
  { value: "IN_REVIEW", label: "Đang xử lý" },
  { value: "DECIDED", label: "Đã quyết định" },
  { value: "RESOLVED", label: "Đã đóng" },
  { value: "", label: "Tất cả" },
];

export const SUBJECT_TYPE: Record<CaseSubjectType, string> = {
  USER: "Người chơi",
  MATCH: "Kèo",
  MESSAGE: "Tin nhắn",
  PAYMENT: "Thanh toán",
  ATTENDANCE: "Điểm danh",
  REVIEW: "Đánh giá",
};

/** The reporter's own words for each reason (F9's report panel), so both sides read the same thing. */
export const CASE_REASON: Record<CaseReason, string> = Object.fromEntries(
  REPORT_REASONS.map((reason) => [reason.value, reason.label]),
) as Record<CaseReason, string>;

export const ACCOUNT_STATE: Record<AccountState, string> = {
  UNVERIFIED: "Chưa xác minh email",
  ACTIVE: "Hoạt động",
  RESTRICTED: "Hạn chế",
  SUSPENDED: "Đã khóa",
};

export const VENUE_STATUS: Record<VenueStatus, string> = { DRAFT: "Nháp", PUBLISHED: "Đã đăng", HIDDEN: "Đã ẩn" };

export const VENUE_FILTERS: Filter<VenueStatus>[] = [
  { value: "DRAFT", label: "Nháp" },
  { value: "PUBLISHED", label: "Đã đăng" },
  { value: "HIDDEN", label: "Đã ẩn" },
  { value: "", label: "Tất cả" },
];

/** What each audit action was, for the case timeline. */
export const AUDIT_ACTION: Record<string, string> = {
  ASSIGN: "Nhận xử lý",
  DECIDE: "Ra quyết định",
  APPEAL: "Kháng nghị",
  OWNER_ACTION: "Sửa dữ liệu",
};

/**
 * The filter a queue shows: the link's value, "" for "Tất cả" (sent as status=all, since an absent
 * status means the queue's default), and the default for anything the list does not know.
 */
export function pickFilter<T extends string>(filters: Filter<T>[], raw: string | string[] | undefined, fallback: T | ""): T | "" {
  if (typeof raw !== "string") return fallback;
  if (raw === "all") return "";
  return filters.some((filter) => filter.value === raw) ? (raw as T | "") : fallback;
}

const STAMP = new Intl.DateTimeFormat("vi-VN", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: "Asia/Ho_Chi_Minh",
});

/** "08/12/2026 14:05", Vietnam time. */
export function formatStamp(instant: string): string {
  const parts = STAMP.formatToParts(new Date(instant));
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("day")}/${part("month")}/${part("year")} ${part("hour")}:${part("minute")}`;
}

const NUMBER = new Intl.NumberFormat("vi-VN");

/** "1.204", the Vietnamese way. */
export function formatCount(value: number): string {
  return NUMBER.format(value);
}

/** A 0..1 rate as "37,5%", or "—" when there was nothing to divide (the API sends 0 then too). */
export function formatRate(rate: number, base: number): string {
  if (base === 0) return "—";
  return `${new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 }).format(rate * 100)}%`;
}

/**
 * Whether the player may still appeal, from the API's deadline. The API sends a deadline only while an
 * appeal is possible in principle; it may already have passed, which the page must say, not offer.
 */
export function appealOpen(appealableUntil: string | null, now: Date): boolean {
  return appealableUntil !== null && Date.parse(appealableUntil) >= now.getTime();
}

/** Permissions as an admin reads them on an account page; an unknown one is shown as the API names it. */
export const PERMISSION_LABEL: Record<string, string> = {
  "matches.publish.own": "Tổ chức kèo",
  "identity.organizer.review": "Duyệt đơn Host",
  "identity.account.manage": "Quản lý tài khoản, báo cáo vi phạm và số liệu",
  "identity.permission.grant": "Cấp quyền cho người khác",
  "venues.manage.global": "Quản lý mọi sân",
};
