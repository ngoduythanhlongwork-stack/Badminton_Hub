import { expect, test } from "vitest";
import { safeNext } from "./navigation";

// `/login?next=…` must never become an open redirect to another site.
test.each([
  ["/matches/abc", "/matches/abc"],
  ["/activity?tab=upcoming#top", "/activity?tab=upcoming#top"],
  ["https://evil.example", "/matches"],
  ["//evil.example", "/matches"],
  ["/\\evil.example", "/matches"],
  ["/%5Cevil.example", "/matches"],
  // new URL() removes dot segments; the normalised path must not start with // either.
  ["/.//evil.example", "/matches"],
  ["/%2e//evil.example", "/matches"],
  ["/a/..//evil.example", "/matches"],
  ["javascript:alert(1)", "/matches"],
  ["/login", "/matches"],
  ["", "/matches"],
  [null, "/matches"],
  [undefined, "/matches"],
])("safeNext(%s) -> %s", (input, expected) => expect(safeNext(input)).toBe(expected));
