import { describe, expect, test } from "vitest";
import {
  canPublish,
  decisionsOpen,
  groupParticipants,
  pickReason,
  playersToTell,
  readApplication,
  readDraft,
  readPublishedUpdate,
  REJECT_REASONS,
  wallClock,
  zonedInstant,
  type Participant,
} from "./authoring";

const VN = "Asia/Ho_Chi_Minh";
const NOW = new Date("2026-12-07T05:00:00Z");
const VENUE = "55555555-5555-4555-8555-555555555555";
const HOST = "11111111-1111-4111-8111-111111111111";

function form(overrides: Record<string, string | null> = {}): FormData {
  const values: Record<string, string | null> = {
    title: "Đánh đôi giao lưu tối thứ Sáu",
    description: "Kèo giao lưu vui vẻ.",
    format: "DOUBLES",
    style: "SOCIAL",
    venueId: VENUE,
    court: "Sân 1",
    date: "2026-12-11",
    startTime: "19:00",
    endTime: "21:00",
    minLevel: "2",
    maxLevel: "5",
    capacity: "8",
    joinMode: "INSTANT",
    hostPlays: "on",
    rules: "Đến trước 10 phút.",
    courtAttested: "on",
    ...overrides,
  };
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) if (value !== null) data.set(key, value);
  return data;
}

describe("venue wall clock", () => {
  test("19:00 in Ho Chi Minh City is 12:00 UTC, and reads back as 19:00", () => {
    const instant = zonedInstant("2026-12-11", "19:00", VN);
    expect(instant?.toISOString()).toBe("2026-12-11T12:00:00.000Z");
    expect(wallClock(instant!, VN)).toEqual({ date: "2026-12-11", time: "19:00" });
  });

  test("a venue in another zone is written in its own clock, not the browser's or Vietnam's", () => {
    expect(zonedInstant("2026-07-01", "19:00", "Europe/Paris")?.toISOString()).toBe("2026-07-01T17:00:00.000Z");
    expect(zonedInstant("2026-12-01", "19:00", "Europe/Paris")?.toISOString()).toBe("2026-12-01T18:00:00.000Z");
  });

  test("an impossible date or time is no instant at all", () => {
    expect(zonedInstant("2026-02-30", "19:00", VN)).toBeNull();
    expect(zonedInstant("2026-12-11", "24:00", VN)).toBeNull();
    expect(zonedInstant("", "19:00", VN)).toBeNull();
  });
});

describe("readDraft", () => {
  test("a complete form becomes a free draft in UTC with the court attested", () => {
    const { request, errors } = readDraft(form(), VN, NOW);
    expect(errors).toEqual({});
    expect(request).toMatchObject({
      startAt: "2026-12-11T12:00:00.000Z",
      endAt: "2026-12-11T14:00:00.000Z",
      feeMinor: 0,
      depositMinor: 0,
      currency: "VND",
      hostPlays: true,
      courtAttested: true,
      capacity: 8,
    });
  });

  test("an end at or before the start is refused on the end time", () => {
    expect(readDraft(form({ startTime: "21:00", endTime: "19:00" }), VN, NOW).errors.endTime).toBe("Giờ kết thúc phải sau giờ bắt đầu.");
    expect(readDraft(form({ endTime: "19:00" }), VN, NOW).errors.endTime).toBeDefined();
  });

  test("a start that has passed is refused: the API only takes future matches", () => {
    expect(readDraft(form({ date: "2026-12-07", startTime: "11:00", endTime: "13:00" }), VN, NOW).errors.startTime).toMatch(/đã qua/);
  });

  test("the court must be attested: the Host books it outside the app (PRD E05)", () => {
    expect(readDraft(form({ courtAttested: null }), VN, NOW).errors.courtAttested).toBe("Xác nhận bạn đã đặt sân trước khi lưu.");
  });

  test("the level range cannot run backwards, and capacity stays within 2–40", () => {
    expect(readDraft(form({ minLevel: "5", maxLevel: "2" }), VN, NOW).errors.maxLevel).toBeDefined();
    expect(readDraft(form({ capacity: "1" }), VN, NOW).errors.capacity).toBeDefined();
    expect(readDraft(form({ capacity: "41" }), VN, NOW).errors.capacity).toBeDefined();
    expect(readDraft(form({ capacity: "8.5" }), VN, NOW).errors.capacity).toBeDefined();
  });

  test("blank text is refused even when it is only spaces; values outside the enums are refused", () => {
    const { errors } = readDraft(form({ title: "   ", rules: "", format: "TRIPLES", joinMode: "" }), VN, NOW);
    expect(Object.keys(errors).sort()).toEqual(["format", "joinMode", "rules", "title"]);
  });

  test("not playing leaves the Host out of the places", () => {
    expect(readDraft(form({ hostPlays: null }), VN, NOW).request?.hostPlays).toBe(false);
  });
  test("a paid match carries its fee, deposit and where to send the money", () => {
    const { request, errors } = readDraft(
      form({ fee: "80.000", deposit: "30000", paymentRecipient: "Ngân hàng Demo · 0000", paymentInstructions: "Ghi tên bạn" }),
      VN,
      NOW,
    );
    expect(errors).toEqual({});
    expect(request).toMatchObject({ feeMinor: 80000, depositMinor: 30000, paymentRecipient: "Ngân hàng Demo · 0000", paymentInstructions: "Ghi tên bạn" });
  });

  test("a deposit cannot exceed the fee: the player would be asked for more than the match costs", () => {
    expect(readDraft(form({ fee: "50000", deposit: "60000", paymentRecipient: "x", paymentInstructions: "y" }), VN, NOW).errors.deposit).toBeDefined();
  });

  test("a fee without payment details is refused even with no deposit: the player must know where to pay", () => {
    const { errors } = readDraft(form({ fee: "80000", deposit: "0" }), VN, NOW);
    expect(Object.keys(errors).sort()).toEqual(["paymentInstructions", "paymentRecipient"]);
  });

  test("a free match drops payment details typed before the fee went back to 0", () => {
    const { request } = readDraft(form({ fee: "0", paymentRecipient: "Ngân hàng Demo", paymentInstructions: "Ghi tên" }), VN, NOW);
    expect(request?.feeMinor).toBe(0);
    expect(request).not.toHaveProperty("paymentRecipient");
  });
});

describe("readPublishedUpdate", () => {
  test("capacity may not drop below the places already taken, and says how many", () => {
    expect(readPublishedUpdate(form({ capacity: "2" }), 3).errors.capacity).toBe("Đã có 3 người giữ chỗ, nên số chỗ phải ít nhất 3.");
    expect(readPublishedUpdate(form({ capacity: "3" }), 3).update).toEqual({ description: "Kèo giao lưu vui vẻ.", capacity: 3 });
  });
});

describe("readApplication", () => {
  test("both answers are needed; spaces do not count", () => {
    const data = new FormData();
    data.set("reason", "  ");
    data.set("contact", "Zalo 0901 234 567");
    expect(Object.keys(readApplication(data).errors)).toEqual(["reason"]);
  });
});

describe("pickReason", () => {
  test("a preset is sent as written; 'other' needs the Host's own words, trimmed", () => {
    expect(pickReason(REJECT_REASONS, "Kèo đã đủ đội hình", "")).toEqual({ reason: "Kèo đã đủ đội hình", problem: null });
    expect(pickReason(REJECT_REASONS, "other", "  ").problem).toBe("Nhập lý do.");
    expect(pickReason(REJECT_REASONS, "other", " Sân nhỏ ")).toEqual({ reason: "Sân nhỏ", problem: null });
    expect(pickReason(REJECT_REASONS, "Lý do lạ", "").problem).toBe("Chọn một lý do.");
  });
});

function participant(playerId: string, status: Participant["status"]): Participant {
  return {
    id: crypto.randomUUID(),
    matchId: "m",
    playerId,
    status,
    attendanceRevision: 0,
    createdAt: "2026-12-06T00:00:00Z",
    updatedAt: "2026-12-06T00:00:00Z",
  };
}

describe("participants", () => {
  const list = [
    participant(HOST, "JOINED"),
    participant("a", "REQUESTED"),
    participant("b", "JOINED"),
    participant("c", "AWAITING_PAYMENT"),
    participant("d", "REJECTED"),
    participant("e", "CANCELLED"),
  ];

  test("requests, places and departures are grouped; the Host's own place is not a row to manage", () => {
    const groups = groupParticipants(list, HOST);
    expect(groups.pending.map((p) => p.playerId)).toEqual(["a"]);
    expect(groups.joined.map((p) => p.playerId)).toEqual(["b", "c"]);
    expect(groups.left.map((p) => p.playerId)).toEqual(["d", "e"]);
  });

  test("cancelling tells everyone holding a place but the Host", () => {
    expect(playersToTell(list, HOST)).toBe(2);
  });

  test("decisions close at the start, and on a match that is not open or full", () => {
    expect(decisionsOpen({ status: "OPEN", startAt: "2026-12-07T06:00:00Z" }, NOW)).toBe(true);
    expect(decisionsOpen({ status: "OPEN", startAt: "2026-12-07T05:00:00Z" }, NOW)).toBe(false);
    expect(decisionsOpen({ status: "CANCELLED", startAt: "2026-12-08T05:00:00Z" }, NOW)).toBe(false);
  });

  test("only matches.publish.own lets an account draw up matches", () => {
    expect(canPublish([{ permission: "matches.publish.own" }])).toBe(true);
    expect(canPublish([{ permission: "venues.manage.global" }])).toBe(false);
  });
});
