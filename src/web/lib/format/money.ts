/** Money from integer minor units plus an ISO currency code (ADR-008); VND has no minor unit. */
export function formatMoney(minor: number, currency: string): string {
  const format = new Intl.NumberFormat("vi-VN", { style: "currency", currency });
  const digits = format.resolvedOptions().maximumFractionDigits ?? 0;
  return format.format(minor / 10 ** digits);
}
