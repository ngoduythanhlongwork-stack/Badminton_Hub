// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { expect, test } from "vitest";
import { useIdempotencyKey } from "./idempotency";

// A retry after a network error must reuse the same key, or the API creates a second join/payment.
test("the key survives re-renders and changes only after renew()", () => {
  const { result, rerender } = renderHook(() => useIdempotencyKey());
  const first = result.current.key;
  rerender();
  rerender();
  rerender();
  expect(result.current.key).toBe(first);
  act(() => result.current.renew());
  expect(result.current.key).not.toBe(first);
  expect(result.current.key).toMatch(/^[0-9a-f-]{36}$/);
});
