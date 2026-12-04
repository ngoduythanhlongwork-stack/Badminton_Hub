import { expect, test } from "vitest";
import { formatMoney } from "./money";

// Intl puts a no-break space (U+00A0) before the currency sign; formatMoney keeps it.
test("VND has no minor unit", () => expect(formatMoney(50000, "VND")).toBe("50.000\u00a0₫"));
test("zero is shown, not hidden", () => expect(formatMoney(0, "VND")).toBe("0\u00a0₫"));
test("currencies with cents divide the minor units", () => expect(formatMoney(1250, "USD")).toBe("12,50\u00a0US$"));
