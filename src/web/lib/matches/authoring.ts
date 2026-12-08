import type { components } from "@/lib/api/schema";
import type { ParticipationStatus } from "@/lib/participations/join-state";
import { AMOUNT_MAX, formatMoney, parseAmount } from "@/lib/format/money";
import { isUuid } from "@/lib/ids";
import type { Match } from "./labels";

/*
 * The Host's side of a match (plan F7): the form that draws one up, the wall-clock times it is
 * written in, and the reasons a Host gives a player. Pure functions, run in the browser before the
 * submit and again in the Server Action; the API keeps the final word (matches.validate).
 */

export type MatchDraftRequest = components["schemas"]["MatchDraftRequest"];
export type Participant = components["schemas"]["ParticipantSummary"];
export type OrganizerApplication = components["schemas"]["OrganizerApplication"];

export const TITLE_MAX = 120;
export const TEXT_MAX = 2000;
export const CAPACITY_MIN = 2;
export const CAPACITY_MAX = 40;
export const APPLICATION_MAX = 1000;
export const CONTACT_MAX = 200;
export const RECIPIENT_MAX = 200;
export const INSTRUCTIONS_MAX = 1000;

/* ------------------------------------------------------------------ wall clock in the venue's zone */

function offsetMinutes(instant: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(instant);
  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return Math.round((asUtc - instant.getTime()) / 60_000);
}

const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;

/**
 * The instant at which the venue's clocks read `date` `time` ("2026-12-10", "19:00"), or null when
 * either is malformed. Asked twice so a change of offset (summer time) between guess and answer lands right.
 */
export function zonedInstant(date: string, time: string, timeZone: string): Date | null {
  const d = DATE.exec(date);
  const t = TIME.exec(time);
  if (!d || !t) return null;
  const wall = Date.UTC(Number(d[1]), Number(d[2]) - 1, Number(d[3]), Number(t[1]), Number(t[2]));
  const check = new Date(wall);
  if (check.getUTCMonth() !== Number(d[2]) - 1 || check.getUTCDate() !== Number(d[3])) return null;
  let instant = wall - offsetMinutes(new Date(wall), timeZone) * 60_000;
  instant = wall - offsetMinutes(new Date(instant), timeZone) * 60_000;
  return new Date(instant);
}

/** What the venue's clocks read at `instant`: the date and time inputs' values. */
export function wallClock(instant: string | Date, timeZone: string): { date: string; time: string } {
  const at = new Date(instant);
  const local = new Date(at.getTime() + offsetMinutes(at, timeZone) * 60_000);
  const iso = local.toISOString();
  return { date: iso.slice(0, 10), time: iso.slice(11, 16) };
}

/* ------------------------------------------------------------------ the match form */

const FORMATS = ["SINGLES", "DOUBLES", "MIXED"] as const;
const STYLES = ["CASUAL", "SOCIAL", "TRAINING", "COMPETITIVE"] as const;
const JOIN_MODES = ["INSTANT", "APPROVAL_REQUIRED"] as const;

function text(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function oneOf<T extends string>(values: readonly T[], value: string): T | null {
  return (values as readonly string[]).includes(value) ? (value as T) : null;
}

function level(value: string): number | null {
  const rank = Number(value);
  return Number.isInteger(rank) && rank >= 1 && rank <= 6 ? rank : null;
}

export type DraftCheck = { request: MatchDraftRequest | null; errors: Record<string, string> };

/**
 * The form's fields as the API's draft, or the problem with each field. `now` keeps the start in the
 * future. Money (F8): a fee of 0 is a free match; the deposit is the part paid on joining and holds the
 * place. Wherever there is a fee the player must know where to send it, so recipient and instructions
 * are required then (the API asks only when there is a deposit).
 */
export function readDraft(form: FormData, timeZone: string, now: Date): DraftCheck {
  const errors: Record<string, string> = {};
  const title = text(form, "title");
  const description = text(form, "description");
  const rules = text(form, "rules");
  const venueId = text(form, "venueId");
  const court = text(form, "court");
  const format = oneOf(FORMATS, text(form, "format"));
  const style = oneOf(STYLES, text(form, "style"));
  const joinMode = oneOf(JOIN_MODES, text(form, "joinMode"));
  const minLevel = level(text(form, "minLevel"));
  const maxLevel = level(text(form, "maxLevel"));
  const capacityText = text(form, "capacity");
  const capacity = Number(capacityText);

  if (!title) errors.title = "Đặt tên cho kèo, ví dụ “Đánh đôi giao lưu tối thứ Sáu”.";
  else if (title.length > TITLE_MAX) errors.title = `Tên kèo tối đa ${TITLE_MAX} ký tự.`;
  if (!description) errors.description = "Viết vài dòng để người chơi biết kèo thế nào.";
  else if (description.length > TEXT_MAX) errors.description = `Mô tả tối đa ${TEXT_MAX} ký tự.`;
  if (!format) errors.format = "Chọn thể thức.";
  if (!style) errors.style = "Chọn kiểu chơi.";
  if (!isUuid(venueId)) errors.venueId = "Chọn sân trước.";

  const start = zonedInstant(text(form, "date"), text(form, "startTime"), timeZone);
  const end = zonedInstant(text(form, "date"), text(form, "endTime"), timeZone);
  if (!text(form, "date")) errors.date = "Chọn ngày chơi.";
  else if (!start && TIME.test(text(form, "startTime"))) errors.date = "Ngày chơi không hợp lệ.";
  if (!start) errors.startTime ??= "Chọn giờ bắt đầu.";
  else if (start.getTime() <= now.getTime()) errors.startTime = "Giờ bắt đầu đã qua. Chọn một giờ sắp tới.";
  if (!end) errors.endTime = "Chọn giờ kết thúc.";
  else if (start && end.getTime() <= start.getTime()) errors.endTime = "Giờ kết thúc phải sau giờ bắt đầu.";
  if (errors.date) {
    delete errors.startTime;
    delete errors.endTime;
  }

  if (!minLevel) errors.minLevel = "Chọn trình độ thấp nhất.";
  if (!maxLevel) errors.maxLevel = "Chọn trình độ cao nhất.";
  else if (minLevel && maxLevel < minLevel) errors.maxLevel = "Trình độ đến phải bằng hoặc cao hơn trình độ từ.";
  if (!/^\d+$/.test(capacityText) || capacity < CAPACITY_MIN || capacity > CAPACITY_MAX) {
    errors.capacity = `Số người từ ${CAPACITY_MIN} đến ${CAPACITY_MAX}, tính cả bạn nếu bạn chơi.`;
  }
  if (!joinMode) errors.joinMode = "Chọn cách người chơi tham gia.";
  if (!rules) errors.rules = "Ghi luật kèo, ví dụ giờ có mặt, cách xoay cặp, cầu ai mang.";
  else if (rules.length > TEXT_MAX) errors.rules = `Luật kèo tối đa ${TEXT_MAX} ký tự.`;
  if (form.get("courtAttested") !== "on") errors.courtAttested = "Xác nhận bạn đã đặt sân trước khi lưu.";

  const fee = text(form, "fee") === "" ? 0 : parseAmount(text(form, "fee"));
  const deposit = text(form, "deposit") === "" ? 0 : parseAmount(text(form, "deposit"));
  const recipient = text(form, "paymentRecipient");
  const instructions = text(form, "paymentInstructions");
  if (fee === null || fee > AMOUNT_MAX) errors.fee = `Nhập phí bằng số đồng, tối đa ${formatMoney(AMOUNT_MAX, "VND")}; để 0 nếu kèo miễn phí.`;
  if (deposit === null) errors.deposit = "Nhập tiền cọc bằng số đồng; để 0 nếu không thu cọc.";
  else if (fee !== null && deposit > fee) errors.deposit = "Tiền cọc không được lớn hơn phí mỗi người.";
  if (fee !== null && fee > 0) {
    if (!recipient) errors.paymentRecipient = "Ghi tài khoản nhận tiền để người chơi biết chuyển cho ai.";
    if (!instructions) errors.paymentInstructions = "Ghi cách chuyển khoản, ví dụ nội dung cần ghi.";
  }
  if (recipient.length > RECIPIENT_MAX) errors.paymentRecipient = `Tài khoản nhận tiền tối đa ${RECIPIENT_MAX} ký tự.`;
  if (instructions.length > INSTRUCTIONS_MAX) errors.paymentInstructions = `Hướng dẫn tối đa ${INSTRUCTIONS_MAX} ký tự.`;

  if (Object.keys(errors).length > 0) return { request: null, errors };
  const paid = fee! > 0;
  return {
    request: {
      title,
      description,
      format: format!,
      style: style!,
      rules,
      venueId,
      court,
      startAt: start!.toISOString(),
      endAt: end!.toISOString(),
      minLevel: minLevel!,
      maxLevel: maxLevel!,
      capacity,
      feeMinor: fee!,
      depositMinor: deposit!,
      currency: "VND",
      // A free match keeps no payment details, even if some were typed before the fee went back to 0.
      ...(paid && { paymentRecipient: recipient, paymentInstructions: instructions }),
      joinMode: joinMode!,
      hostPlays: form.get("hostPlays") === "on",
      courtAttested: true,
    },
    errors,
  };
}

/** A published match changes only its description and capacity, and never below the places taken. */
export function readPublishedUpdate(form: FormData, occupied: number): { update: { description: string; capacity: number } | null; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  const description = text(form, "description");
  const capacityText = text(form, "capacity");
  const capacity = Number(capacityText);
  const floor = Math.max(CAPACITY_MIN, occupied);
  if (!description) errors.description = "Viết vài dòng để người chơi biết kèo thế nào.";
  else if (description.length > TEXT_MAX) errors.description = `Mô tả tối đa ${TEXT_MAX} ký tự.`;
  if (!/^\d+$/.test(capacityText) || capacity > CAPACITY_MAX) errors.capacity = `Số người từ ${floor} đến ${CAPACITY_MAX}.`;
  else if (capacity < floor) {
    errors.capacity =
      occupied >= CAPACITY_MIN
        ? `Đã có ${occupied} người giữ chỗ, nên số chỗ phải ít nhất ${occupied}.`
        : `Số người từ ${CAPACITY_MIN} đến ${CAPACITY_MAX}.`;
  }
  return Object.keys(errors).length > 0 ? { update: null, errors } : { update: { description, capacity }, errors };
}

/** The organizer application: both answers are read by an Admin, so neither may be blank. */
export function readApplication(form: FormData): { reason: string; contact: string; errors: Record<string, string> } {
  const reason = text(form, "reason");
  const contact = text(form, "contact");
  const errors: Record<string, string> = {};
  if (!reason) errors.reason = "Cho Admin biết bạn định tổ chức kèo thế nào: ở đâu, mấy người, bao lâu một lần.";
  else if (reason.length > APPLICATION_MAX) errors.reason = `Tối đa ${APPLICATION_MAX} ký tự.`;
  if (!contact) errors.contact = "Ghi số điện thoại, Zalo hoặc email để Admin hỏi thêm khi cần.";
  else if (contact.length > CONTACT_MAX) errors.contact = `Tối đa ${CONTACT_MAX} ký tự.`;
  return { reason, contact, errors };
}

/* ------------------------------------------------------------------ reasons the Host gives */

export const OTHER_REASON = "other";
export const REASON_MAX = 500;

/** Players read these word for word (join panel, notifications), so they explain without blaming. */
export const REJECT_REASONS = ["Trình độ chưa hợp với kèo này", "Kèo đã đủ đội hình"] as const;
export const REMOVE_REASONS = ["Kèo thay đổi đội hình", "Không liên lạc được với bạn"] as const;
export const CANCEL_MATCH_REASONS = ["Không đặt được sân", "Không đủ người chơi", "Sân báo sự cố hoặc bảo trì"] as const;
/** A draft was never seen by anyone; the API still wants a reason to close it. */
export const DRAFT_CANCEL_REASON = "Host bỏ nháp";

/** The reason to send from a preset list or "other" with the Host's own words, or the problem to show. */
export function pickReason(presets: readonly string[], choice: string, own: string): { reason: string | null; problem: string | null } {
  if (presets.includes(choice)) return { reason: choice, problem: null };
  if (choice !== OTHER_REASON) return { reason: null, problem: "Chọn một lý do." };
  const reason = own.trim();
  if (!reason) return { reason: null, problem: "Nhập lý do." };
  if (reason.length > REASON_MAX) return { reason: null, problem: `Lý do tối đa ${REASON_MAX} ký tự.` };
  return { reason, problem: null };
}

/* ------------------------------------------------------------------ the people in a match */

export type ParticipantGroups = {
  pending: Participant[];
  joined: Participant[];
  left: Participant[];
};

const PENDING: ParticipationStatus[] = ["REQUESTED"];
const IN: ParticipationStatus[] = ["AWAITING_PAYMENT", "JOINED", "CHECKED_IN", "COMPLETED", "NO_SHOW", "UNKNOWN"];

/** Waiting for the Host, in the match, or out of it, in the order they came; the Host's own place is not listed. */
export function groupParticipants(participants: Participant[], hostId: string): ParticipantGroups {
  const groups: ParticipantGroups = { pending: [], joined: [], left: [] };
  for (const participant of participants) {
    if (participant.playerId === hostId) continue;
    if (PENDING.includes(participant.status)) groups.pending.push(participant);
    else if (IN.includes(participant.status)) groups.joined.push(participant);
    else groups.left.push(participant);
  }
  return groups;
}

/** Whether the Host can still decide on people: before the start of an open or full match (the API's match_not_open). */
export function decisionsOpen(match: Pick<Match, "status" | "startAt">, now: Date): boolean {
  return (match.status === "OPEN" || match.status === "FULL") && new Date(match.startAt).getTime() > now.getTime();
}

/** Players who hold a place and will be told if the match is cancelled (the Host's own place excluded). */
export function playersToTell(participants: Participant[], hostId: string): number {
  return participants.filter((p) => p.playerId !== hostId && (p.status === "JOINED" || p.status === "AWAITING_PAYMENT")).length;
}

export const PUBLISH_PERMISSION = "matches.publish.own";

export function canPublish(permissions: readonly { permission: string }[]): boolean {
  return permissions.some((grant) => grant.permission === PUBLISH_PERMISSION);
}
