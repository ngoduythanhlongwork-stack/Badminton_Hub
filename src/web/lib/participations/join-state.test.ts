import { describe, expect, test } from "vitest";
import type { Match } from "@/lib/matches/labels";
import { cancelReason, isLateCancel, joinState, type Participation, type Viewer } from "./join-state";

const NOW = new Date("2026-12-07T05:00:00Z");
const HOST = "11111111-1111-4111-8111-111111111111";
const PLAYER: Viewer = { kind: "player", accountId: "22222222-2222-4222-8222-222222222222", level: 3 };

function match(overrides: Partial<Match> = {}): Match {
  return {
    id: "33333333-3333-4333-8333-333333333333",
    hostId: HOST,
    title: "Giao lưu",
    description: "",
    format: "DOUBLES",
    style: "SOCIAL",
    rules: "",
    venue: { id: "v", name: "Sân", address: "1 Lữ Gia", area: "Quận 10", timeZone: "Asia/Ho_Chi_Minh", court: "Sân 1" },
    startAt: "2026-12-09T12:00:00Z",
    endAt: "2026-12-09T14:00:00Z",
    minLevel: 2,
    maxLevel: 5,
    capacity: 8,
    occupied: 1,
    feeMinor: 0,
    depositMinor: 0,
    currency: "VND",
    joinMode: "INSTANT",
    hostPlays: true,
    cancellationPolicyVersion: "MVP-2026-10-D15",
    courtAttestation: { source: "HOST", attested: true, attestedAt: "2026-12-01T00:00:00Z", bookingGuaranteed: false },
    status: "OPEN",
    updatedAt: "2026-12-01T00:00:00Z",
    ...overrides,
  } as Match;
}

function participation(status: Participation["status"], decisionReason = ""): Participation {
  return {
    id: "44444444-4444-4444-8444-444444444444",
    matchId: "33333333-3333-4333-8333-333333333333",
    playerId: "22222222-2222-4222-8222-222222222222",
    status,
    decisionReason,
    createdAt: "2026-12-06T00:00:00Z",
    updatedAt: "2026-12-06T00:00:00Z",
  };
}

describe("joinState", () => {
  test("a free instant match in the player's level range can be joined without approval", () => {
    expect(joinState(match(), null, PLAYER, NOW)).toEqual({ kind: "open", needsApproval: false, previous: null });
  });

  test("the Host of the match is told so, even though they hold a joined place (host plays)", () => {
    const host: Viewer = { kind: "player", accountId: HOST, level: 4 };
    expect(joinState(match(), participation("JOINED"), host, NOW).kind).toBe("host");
  });

  test("a joined player on a now full match still sees that they are in, and may cancel", () => {
    const state = joinState(match({ status: "FULL", occupied: 8 }), participation("JOINED"), PLAYER, NOW);
    expect(state).toMatchObject({ kind: "joined", cancellable: true });
  });

  test("a joined place can no longer be cancelled once the match has started", () => {
    const state = joinState(match({ startAt: "2026-12-07T04:00:00Z", status: "IN_PROGRESS" }), participation("JOINED"), PLAYER, NOW);
    expect(state).toMatchObject({ kind: "joined", cancellable: false });
  });

  test("a waiting request is shown as waiting, not as joined", () => {
    expect(joinState(match({ joinMode: "APPROVAL_REQUIRED" }), participation("REQUESTED"), PLAYER, NOW).kind).toBe("requested");
  });

  test("a rejection carries the Host's reason", () => {
    expect(joinState(match(), participation("REJECTED", " Kèo cần người đánh đôi nam "), PLAYER, NOW)).toEqual({
      kind: "declined",
      status: "REJECTED",
      reason: "Kèo cần người đánh đôi nam",
    });
  });

  test("after cancelling, the player may join again and is reminded they left", () => {
    expect(joinState(match(), participation("CANCELLED"), PLAYER, NOW)).toEqual({
      kind: "open",
      needsApproval: false,
      previous: "CANCELLED",
    });
  });

  test("a full match offers no button (the API would answer match_full)", () => {
    expect(joinState(match({ status: "FULL", occupied: 8 }), null, PLAYER, NOW).kind).toBe("full");
  });

  test("a match that has started takes nobody new, even if the API still lists it open", () => {
    expect(joinState(match({ startAt: "2026-12-07T04:59:00Z" }), null, PLAYER, NOW).kind).toBe("closed");
  });

  test("a cancelled match says so before anything about the viewer", () => {
    expect(joinState(match({ status: "CANCELLED" }), null, { kind: "guest" }, NOW).kind).toBe("cancelled_match");
  });

  test("the reason is shown only to someone whose place ended with the match: a player who left earlier wrote their own", () => {
    const cancelled = match({ status: "CANCELLED", updatedAt: "2026-12-06T00:00:00Z" });
    const reasonFor = (p: Participation) => joinState(cancelled, p, PLAYER, NOW);
    expect(reasonFor(participation("CANCELLED", "Không đặt được sân"))).toEqual({ kind: "cancelled_match", reason: "Không đặt được sân" });
    const left = { ...participation("CANCELLED", "Bận việc đột xuất"), updatedAt: "2026-12-05T00:00:00Z" };
    expect(reasonFor(left)).toEqual({ kind: "cancelled_match", reason: null });
  });

  test("guests and players without a finished profile are sent to finish that first", () => {
    expect(joinState(match(), null, { kind: "guest" }, NOW).kind).toBe("guest");
    expect(joinState(match(), null, { kind: "incomplete" }, NOW).kind).toBe("incomplete");
  });

  test("a match with a fee is joined like any other: the fee is only information (D-33)", () => {
    expect(joinState(match({ feeMinor: 80000 }), null, PLAYER, NOW).kind).toBe("open");
  });

  test("an instant match outside the player's level is explained, but the Host may approve anyone", () => {
    expect(joinState(match({ minLevel: 5, maxLevel: 6 }), null, PLAYER, NOW).kind).toBe("level");
    expect(joinState(match({ minLevel: 5, maxLevel: 6, joinMode: "APPROVAL_REQUIRED" }), null, PLAYER, NOW)).toEqual({
      kind: "open",
      needsApproval: true,
      previous: null,
    });
  });

  test("the level range is inclusive at both ends", () => {
    expect(joinState(match({ minLevel: 3, maxLevel: 3 }), null, PLAYER, NOW).kind).toBe("open");
  });
});

describe("late cancellation (D-15, 6 hours)", () => {
  test("exactly 6 hours before the start is still on time; a minute later is late", () => {
    expect(isLateCancel("2026-12-07T11:00:00Z", NOW)).toBe(false);
    expect(isLateCancel("2026-12-07T10:59:00Z", NOW)).toBe(true);
  });
});

describe("cancelReason", () => {
  test("a preset reason is sent as written", () => {
    expect(cancelReason("Trùng lịch khác", "")).toEqual({ reason: "Trùng lịch khác", problem: null });
  });

  test("no choice, or a value that is not one of the presets, is refused", () => {
    expect(cancelReason("", "").problem).toBe("Chọn một lý do.");
    expect(cancelReason("Lý do bịa", "").problem).toBe("Chọn một lý do.");
  });

  test("'other' needs words of its own: blanks are refused, the text is trimmed", () => {
    expect(cancelReason("other", "   ").problem).toBe("Nhập lý do hủy.");
    expect(cancelReason("other", "  Kẹt xe  ")).toEqual({ reason: "Kẹt xe", problem: null });
    expect(cancelReason("other", "a".repeat(501)).problem).toMatch(/500/);
  });
});
