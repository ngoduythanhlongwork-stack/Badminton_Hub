import { describe, expect, test } from "vitest";
import type { components } from "@/lib/api/schema";
import { adminAccess } from "./access";
import { missingForPublish, publishProblem, readRationale, readVenueDraft } from "./commands";
import { APPLICATION_FILTERS, appealOpen, formatRate, pickFilter } from "./labels";

type Grant = components["schemas"]["PermissionGrant"];

function me(permissions: Grant[], state: "ACTIVE" | "SUSPENDED" | "RESTRICTED" | "UNVERIFIED" = "ACTIVE") {
  return { account: { id: "a", email: "a@example.com", state, emailVerifiedAt: null }, permissions };
}

const global = (permission: Grant["permission"]): Grant => ({ permission, scopeType: "GLOBAL", scopeId: "" });

describe("adminAccess", () => {
  // A regular account must get 404 on /admin/*, so it cannot even learn the console exists.
  test("an account without an admin permission has no console", () => {
    expect(adminAccess(null)).toBeNull();
    expect(adminAccess(me([{ permission: "matches.publish.own", scopeType: "OWN", scopeId: "" }]))).toBeNull();
  });

  // Each section follows the permission the API checks for it, so a screen never offers what the API refuses.
  test("sections follow the API's permissions", () => {
    const reviewer = adminAccess(me([global("identity.organizer.review")]));
    expect([...(reviewer?.sections ?? [])]).toEqual(["organizers"]);
    expect(reviewer?.manageAccounts).toBe(false);
    const manager = adminAccess(me([global("identity.account.manage")]));
    expect([...(manager?.sections ?? [])].sort()).toEqual(["metrics", "moderation"]);
    expect(manager?.manageAccounts).toBe(true);
  });

  test("a grant scoped to one thing does not open the console", () => {
    expect(adminAccess(me([{ permission: "venues.manage.global", scopeType: "VENUE", scopeId: "v" }]))).toBeNull();
  });

  // The API treats a suspended admin as holding nothing; the console must not show them a frame of refusals.
  test("a suspended admin has no console", () => {
    expect(adminAccess(me([global("identity.account.manage")], "SUSPENDED"))).toBeNull();
  });
});

describe("pickFilter", () => {
  test("a queue opens on its default, 'all' clears the filter, anything unknown falls back", () => {
    expect(pickFilter(APPLICATION_FILTERS, undefined, "PENDING")).toBe("PENDING");
    expect(pickFilter(APPLICATION_FILTERS, "all", "PENDING")).toBe("");
    expect(pickFilter(APPLICATION_FILTERS, "REVOKED", "PENDING")).toBe("REVOKED");
    expect(pickFilter(APPLICATION_FILTERS, "DROP TABLE", "PENDING")).toBe("PENDING");
  });
});

describe("readRationale", () => {
  // The API refuses a blank rationale; the reason is what the audit keeps, so it is never optional.
  test("a blank or whitespace reason is refused, a real one is trimmed", () => {
    expect(readRationale("   ").problem).not.toBeNull();
    expect(readRationale("  Đã xác minh qua Zalo  ")).toEqual({ value: "Đã xác minh qua Zalo", problem: null });
    expect(readRationale("a".repeat(1001)).problem).toContain("1.000");
  });
});

describe("appealOpen", () => {
  const now = new Date("2026-12-08T10:00:00Z");
  // The API sends a deadline that may already have passed; offering the appeal then would end in a 409.
  test("open until the deadline, inclusive; closed after it or without one", () => {
    expect(appealOpen("2026-12-08T10:00:00Z", now)).toBe(true);
    expect(appealOpen("2026-12-08T09:59:59Z", now)).toBe(false);
    expect(appealOpen(null, now)).toBe(false);
  });
});

describe("formatRate", () => {
  test("a rate over nothing is a dash, not 0%", () => {
    expect(formatRate(0, 0)).toBe("—");
    expect(formatRate(0.375, 8)).toBe("37,5%");
  });
});

describe("readVenueDraft", () => {
  const now = new Date("2026-12-08T10:00:00Z");
  const form = (values: Record<string, string>) => (name: string) => values[name] ?? "";

  // PUT replaces the venue in full: the editor must send every list, and keep photos it does not edit.
  test("a full form becomes the API's draft, keeping the photos it was given", () => {
    const { request, errors } = readVenueDraft(
      form({
        name: " Sân Kỳ Hòa ",
        address: "16 Lê Hồng Phong",
        area: "Quận 10",
        latitude: "10,7626",
        longitude: "106.6667",
        openingHours: "05:00–22:00\n\n",
        courts: "Sân A\r\nSân B",
        priceAmount: "120.000",
        priceUnit: "COURT_HOUR",
        priceSource: "PHONE",
      }),
      ["photo-1"],
      now,
    );
    expect(errors).toEqual({});
    expect(request).toMatchObject({
      name: "Sân Kỳ Hòa",
      latitude: 10.7626,
      longitude: 106.6667,
      openingHours: ["05:00–22:00"],
      courts: ["Sân A", "Sân B"],
      amenities: [],
      photos: ["photo-1"],
      timeZone: "Asia/Ho_Chi_Minh",
      price: { amountMinor: 120000, currency: "VND", unit: "COURT_HOUR", sourceKind: "PHONE", updatedAt: now.toISOString() },
    });
  });

  // The API rejects half a coordinate pair; the form says which half is missing.
  test("one coordinate without the other is refused", () => {
    expect(readVenueDraft(form({ name: "Sân", latitude: "10.7" }), [], now).errors).toHaveProperty("longitude");
    expect(readVenueDraft(form({ name: "Sân", latitude: "91", longitude: "106" }), [], now).errors).toHaveProperty("latitude");
    expect(readVenueDraft(form({ name: "Sân", latitude: "abc", longitude: "106" }), [], now).errors).toHaveProperty("latitude");
  });

  // Venues loaded from a reviewed list carry the source "LISTING". Saving one in the editor must not
  // turn that into "the venue published this price", which nobody checked.
  test("a price read from a listing article keeps that source through an edit", () => {
    const { request } = readVenueDraft(form({ name: "Sân Kỳ Hòa", priceAmount: "40000", priceSource: "LISTING" }), [], now);
    expect(request?.price).toMatchObject({ amountMinor: 40000, sourceKind: "LISTING" });
  });

  test("only the name is required for a draft; a blank price sends none", () => {
    const { request } = readVenueDraft(form({ name: "Sân Hoa Lư" }), [], now);
    expect(request).toMatchObject({ name: "Sân Hoa Lư", latitude: null, longitude: null, price: null });
    expect(readVenueDraft(form({}), [], now).errors).toHaveProperty("name");
  });
});

describe("missingForPublish", () => {
  // The API answers a bare 400 when publishing fails; the admin must be told what to add.
  test("names every field publishing still needs", () => {
    const venue = { address: "", area: "Quận 10", latitude: null, longitude: null, timeZone: "Asia/Ho_Chi_Minh", openingHours: [] };
    expect(missingForPublish(venue)).toEqual(["địa chỉ", "tọa độ (vĩ độ và kinh độ)", "giờ mở cửa"]);
    expect(publishProblem([])).toBeNull();
    expect(publishProblem(["tọa độ (vĩ độ và kinh độ)"])).toContain("tọa độ");
  });
});
