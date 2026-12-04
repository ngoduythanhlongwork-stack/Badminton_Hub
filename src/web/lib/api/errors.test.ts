import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";
import { ApiError, DEFAULT_ERROR_MESSAGE, messageFor, unwrap } from "./errors";

const openapi = JSON.parse(readFileSync(fileURLToPath(new URL("../../../../docs/api/openapi.json", import.meta.url)), "utf8"));
const codes: string[] = openapi.components.schemas.ErrorBody.properties.error.properties.code.enum;

// A new backend error code must get Vietnamese copy before the web ships; this lists any that are missing.
test("every error code in the API contract has its own Vietnamese message", () => {
  const missing = codes.filter((code) => messageFor(code) === DEFAULT_ERROR_MESSAGE);
  expect(missing).toEqual([]);
});

test("an unknown code falls back to the generic message", () => {
  expect(messageFor("something_new")).toBe("Đã có lỗi xảy ra. Vui lòng thử lại.");
});

test("unwrap returns data on success", () => {
  expect(unwrap({ data: { id: 1 }, response: new Response(null, { status: 200 }) })).toEqual({ id: 1 });
});

test("unwrap throws ApiError with the server's code and request id", () => {
  const error = { error: { code: "match_full", message: "Match is full.", requestId: "req-1" } };
  try {
    unwrap({ error, response: new Response(null, { status: 409 }) });
    expect.unreachable();
  } catch (thrown) {
    expect(thrown).toBeInstanceOf(ApiError);
    expect(thrown).toMatchObject({ status: 409, code: "match_full", message: "Match is full.", requestId: "req-1" });
  }
});

test("unwrap turns a body that is not an ErrorBody into internal_error", () => {
  expect(() => unwrap({ error: "Bad Gateway", response: new Response(null, { status: 502 }) })).toThrow(
    expect.objectContaining({ status: 502, code: "internal_error" }),
  );
});
