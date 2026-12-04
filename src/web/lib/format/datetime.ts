/**
 * "Thứ Bảy, 05/12/2026 · 19:00–21:00", always in the venue's IANA zone, never the reader's
 * (AGENTS.md: timestamps are UTC, display uses the venue time zone).
 */
export function formatMatchTime(startAt: string, endAt: string, timeZone: string): string {
  const start = new Date(startAt);
  const end = new Date(endAt);
  const weekday = new Intl.DateTimeFormat("vi-VN", { weekday: "long", timeZone }).format(start);
  const date = new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric", timeZone }).format(start);
  const time = new Intl.DateTimeFormat("vi-VN", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone });
  return `${weekday}, ${date} · ${time.format(start)}–${time.format(end)}`;
}
