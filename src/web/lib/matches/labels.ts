import type { components } from "@/lib/api/schema";
import { formatMoney } from "@/lib/format/money";
import { SKILL_LEVELS, type SkillLevel } from "@/lib/players/labels";

export type Match = components["schemas"]["Match"];
export type MatchStatus = components["schemas"]["MatchStatus"];
export type JoinMode = components["schemas"]["JoinMode"];

/** Every status a visitor can see; DRAFT never leaves the Host's own screens. */
export const MATCH_STATUS: Record<Exclude<MatchStatus, "DRAFT">, string> = {
  OPEN: "Đang nhận người",
  FULL: "Đã đủ người",
  IN_PROGRESS: "Đang diễn ra",
  COMPLETED: "Đã kết thúc",
  CANCELLED: "Đã hủy",
};

export const JOIN_MODE: Record<JoinMode, { label: string; description: string }> = {
  INSTANT: {
    label: "Vào ngay",
    description: "Còn chỗ là bạn có tên trong kèo, không cần chờ duyệt.",
  },
  APPROVAL_REQUIRED: {
    label: "Host duyệt",
    description: "Bạn gửi yêu cầu, Host xem hồ sơ rồi nhận hoặc từ chối.",
  },
};

/*
 * Why a match was recommended (GET /recommendations/matches, reasons). Plain words the player can
 * check against the match. SAME_AREA is "Cùng khu vực", never "gần bạn": the API compares area
 * names, not distance (plan F5). A code the web does not know yet is left out, not shown raw.
 */
export const REASONS: Record<string, string> = {
  SKILL_MATCH: "Cùng trình độ",
  SAME_AREA: "Cùng khu vực",
  USUAL_TIME: "Đúng giờ bạn hay chơi",
  FORMAT_MATCH: "Đúng thể thức bạn thích",
  STYLE_MATCH: "Đúng kiểu chơi bạn thích",
  RELIABLE_HOST: "Host đúng hẹn",
};

export function reasonLabels(codes: readonly string[]): string[] {
  return codes.flatMap((code) => (REASONS[code] ? [REASONS[code]] : []));
}

/** Levels are 1–6 in the API, in the catalogue order of the onboarding levels. */
export function levelRank(level: SkillLevel): number {
  return SKILL_LEVELS.findIndex((option) => option.value === level) + 1;
}

export function levelLabel(rank: number): string {
  return SKILL_LEVELS[rank - 1]?.label ?? `Mức ${rank}`;
}

export function levelRange(min: number, max: number): string {
  if (min <= 1 && max >= SKILL_LEVELS.length) return "Mọi trình độ";
  if (min === max) return levelLabel(min);
  return `${levelLabel(min)} – ${levelLabel(max)}`;
}

export function openSlots(match: Pick<Match, "capacity" | "occupied">): number {
  return Math.max(0, match.capacity - match.occupied);
}

/** Said wherever a fee is shown before joining (MA-BR11), word for word. */
export const FEE_NOTE = "Trả trực tiếp cho Host. Badminton Hub không giữ hay xác nhận tiền.";

/** "Miễn phí" or "80.000 ₫/người". */
export function feeText(match: Pick<Match, "feeMinor" | "currency">): string {
  return match.feeMinor === 0 ? "Miễn phí" : `${formatMoney(match.feeMinor, match.currency)}/người`;
}
