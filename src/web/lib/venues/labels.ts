import type { components } from "@/lib/api/schema";
import { formatMoney } from "@/lib/format/money";

type VenuePrice = components["schemas"]["VenuePrice"];

/** Units the venue editor uses; anything else is shown as written. */
const UNITS: Record<string, string> = { HOUR: "giờ", COURT_HOUR: "giờ/sân", SESSION: "buổi", MONTH: "tháng" };

/** "120.000 ₫/giờ", or null when the venue has no price guidance. */
export function venuePrice(price: VenuePrice | null): string | null {
  if (!price) return null;
  const unit = price.unit ? `/${UNITS[price.unit.toUpperCase()] ?? price.unit}` : "";
  return `${formatMoney(price.amountMinor, price.currency)}${unit}`;
}
