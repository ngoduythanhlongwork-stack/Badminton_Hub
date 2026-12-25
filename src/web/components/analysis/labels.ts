import type { Format } from "@/lib/analysis/court";

export const FORMAT_LABEL: Record<Format, string> = { SINGLES: "Đánh đơn", DOUBLES: "Đánh đôi" };

/** "24/12/2026" on Vietnam's calendar. */
export function madeOn(instant: string): string {
  return new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric" }).format(
    new Date(instant),
  );
}
