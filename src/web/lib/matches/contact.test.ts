import { describe, expect, test } from "vitest";
import { contactProblem, HOST_CONTACT_MAX, phoneIn } from "./contact";

describe("phoneIn: the 'Gọi' button must dial the Host, never a wrong number", () => {
  test.each([
    ["0901 234 567 (Zalo)", "0901234567"],
    ["+84 901.234.567", "+84901234567"],
    ["Long, 0901-234-567", "0901234567"],
    ["028 3812 3456", "02838123456"],
    ["0901234567 0 912 345 678", "0901234567"],
    ["0901234567 0912345678", "0901234567"],
    ["MB 0333 444 555 66, Zalo 0901234567", "0901234567"],
    ["0901 234 567 - 19h", "0901234567"],
  ])("%s → %s", (contact, phone) => expect(phoneIn(contact)).toBe(phone));

  test.each([
    "Zalo: Long cầu lông",
    "Sân 12, 19:00",
    "090123456",
    "STK 0901234567890",
    "STK 0901 234 567 890",
    "STK 1903 0901 234 567",
    "19001234567",
    "",
  ])("%s has none", (contact) => expect(phoneIn(contact)).toBeNull());
});

describe("contactProblem", () => {
  test("a contact is needed: without it the player and the Host cannot settle the place", () => {
    expect(contactProblem("")).toBe("Ghi số điện thoại hoặc Zalo để người chơi liên hệ với bạn.");
  });

  test("one line of at most 200 characters, counted as the API counts them", () => {
    expect(contactProblem("0901 234 567 (Zalo)")).toBeNull();
    expect(contactProblem("🏸".repeat(HOST_CONTACT_MAX))).toBeNull();
    expect(contactProblem("a".repeat(HOST_CONTACT_MAX + 1))).toMatch(/200/);
    expect(contactProblem("a\nb")).toMatch(/một dòng/);
  });
});
