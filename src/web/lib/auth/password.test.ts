import { expect, test } from "vitest";
import { emailProblem, passwordProblem, PASSWORD_MAX, PASSWORD_MIN } from "./password";

// D-10: 12–128 characters, counted as the API counts them (Unicode code points, not UTF-16 units).
test("the limits match the API", () => {
  expect([PASSWORD_MIN, PASSWORD_MAX]).toEqual([12, 128]);
});

test.each([
  ["", "Nhập mật khẩu."],
  ["12345678901", "Mật khẩu cần ít nhất 12 ký tự."],
  ["123456789012", null],
  ["x".repeat(128), null],
  ["x".repeat(129), "Mật khẩu tối đa 128 ký tự."],
])("passwordProblem(%j) -> %j", (value, expected) => {
  expect(passwordProblem(value)).toBe(expected);
});

// Vietnamese diacritics and emoji: the API counts code points, so must we.
test("counts code points, not UTF-16 units", () => {
  expect(passwordProblem("😀".repeat(11))).toBe("Mật khẩu cần ít nhất 12 ký tự.");
  expect(passwordProblem("đ".repeat(12))).toBeNull();
});

test.each([
  ["", "Nhập email."],
  ["   ", "Nhập email."],
  ["ten-gmail.com", "Email chưa đúng định dạng, ví dụ ten@gmail.com."],
  [" ten@gmail.com ", null],
])("emailProblem(%j) -> %j", (value, expected) => {
  expect(emailProblem(value)).toBe(expected);
});
