/** Money from integer minor units plus an ISO currency code (ADR-008); VND has no minor unit. */
export function formatMoney(minor: number, currency: string): string {
  const format = new Intl.NumberFormat("vi-VN", { style: "currency", currency });
  const digits = format.resolvedOptions().maximumFractionDigits ?? 0;
  return format.format(minor / 10 ** digits);
}

/** The largest single amount the forms take: far above any court fee, low enough to catch a slipped zero. */
export const AMOUNT_MAX = 10_000_000;

/** A whole number of đồng from a number field ("30000", "30.000" or "30 000"); null when it is not one. */
export function parseAmount(raw: string): number | null {
  const digits = raw.trim().replace(/[\s.]/g, "");
  if (!/^\d{1,9}$/.test(digits)) return null;
  return Number(digits);
}
