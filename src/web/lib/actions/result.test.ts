import { expect, test } from "vitest";
import { ApiError } from "../api/errors";
import { toActionError } from "./result";

test("an ApiError becomes a failed result with Vietnamese copy for its code", () => {
  const result = toActionError(new ApiError(409, "match_full", "Match is full.", "req-1"));
  expect(result).toEqual({ ok: false, code: "match_full", message: "Kèo đã đủ người." });
});

test("field errors from the API details are passed through", () => {
  const result = toActionError(
    new ApiError(400, "validation_failed", "Invalid.", "req-2", { fields: { email: "Email không hợp lệ." } }),
  );
  expect(result).toMatchObject({ ok: false, code: "validation_failed", fieldErrors: { email: "Email không hợp lệ." } });
});

// A thrown fetch (API down, DNS, timeout) must not be reported as success or leak internals.
test("anything else becomes network_error", () => {
  expect(toActionError(new TypeError("fetch failed"))).toEqual({
    ok: false,
    code: "network_error",
    message: "Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.",
  });
});
