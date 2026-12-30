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

/** "19:00–21:00" in the venue's zone. */
export function formatTimeRange(startAt: string, endAt: string, timeZone: string): string {
  const time = new Intl.DateTimeFormat("vi-VN", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone });
  return `${time.format(new Date(startAt))}–${time.format(new Date(endAt))}`;
}

/** "13:46" in the given zone. */
export function formatClock(instant: string, timeZone: string): string {
  return new Intl.DateTimeFormat("vi-VN", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone }).format(new Date(instant));
}

/** "Hôm nay", "Ngày mai" or "Thứ Bảy, 05/12": the day a match is on, on the venue's calendar. */
export function formatMatchDay(startAt: string, timeZone: string, now: Date): string {
  const day = (instant: Date) => new Intl.DateTimeFormat("en-CA", { timeZone }).format(instant);
  const start = new Date(startAt);
  const startDay = day(start);
  if (startDay === day(now)) return "Hôm nay";
  if (startDay === day(new Date(now.getTime() + 86_400_000))) return "Ngày mai";
  const weekday = new Intl.DateTimeFormat("vi-VN", { weekday: "long", timeZone }).format(start);
  // vi-VN writes a day and month alone as "05-12"; the full dates elsewhere use slashes.
  const parts = new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", timeZone }).formatToParts(start);
  const part = (type: string) => parts.find((item) => item.type === type)?.value;
  return `${weekday}, ${part("day")}/${part("month")}`;
}

/** "19:00, thứ Bảy, 05/12": a moment inside a sentence, on the venue's clock. */
export function atTime(instant: string, timeZone: string, now: Date): string {
  const day = formatMatchDay(instant, timeZone, now);
  return `${formatClock(instant, timeZone)}, ${day.charAt(0).toLowerCase()}${day.slice(1)}`;
}
