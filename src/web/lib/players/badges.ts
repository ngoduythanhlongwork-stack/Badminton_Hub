import type { components } from "@/lib/api/schema";

/*
 * The four play badges (D-26). The API decides what is earned; this file only names them. No points,
 * no ranking, no streaks, no comparison between players: each card speaks only about its owner.
 */

export type Badge = components["schemas"]["Badge"];
export type BadgeCode = Badge["code"];

export const BADGES: Record<BadgeCode, { name: string; condition: string; unit: string }> = {
  FIRST_MATCH: { name: "Kèo đầu tiên", condition: "Có mặt ở kèo đầu tiên, Host điểm danh.", unit: "kèo" },
  PRESENT_10: { name: "Có mặt 10 kèo", condition: "Có mặt ở 10 kèo khác nhau.", unit: "kèo" },
  NEW_PARTNERS: { name: "Bạn chơi mới", condition: "Cùng có mặt với 10 người chơi khác nhau.", unit: "người" },
  STEADY_HOST: { name: "Host giữ kèo", condition: "Tổ chức 5 kèo diễn ra tới khi hoàn tất.", unit: "kèo" },
};

/** The API's order, with anything unknown to this client left out rather than shown without a name. */
export function knownBadges(items: readonly Badge[]): Badge[] {
  return items.filter((badge) => badge.code in BADGES);
}

/** "08/12/2026": the day the qualifying match ended, on Vietnam's calendar. */
export function earnedOn(instant: string): string {
  return new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric" }).format(
    new Date(instant),
  );
}

/** "3/10 kèo": progress never past the target, whatever the API sends. */
export function progressText(badge: Badge): string {
  return `${Math.min(badge.progress, badge.target)}/${badge.target} ${BADGES[badge.code].unit}`;
}
