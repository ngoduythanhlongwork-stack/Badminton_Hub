import { describe, expect, it } from "vitest";
import { readReport } from "./report";
import { attendancePhase, readReview } from "./review";
import { byDay, canWrite, checkMessage, dayLabel, mergeMessages, type Message } from "./room";

const ZONE = "Asia/Ho_Chi_Minh";
const MATCH = "7c6f1f9e-4c1a-4e7a-9a43-2f0a7f3d9b10";
const PLAYER = "2f1d3c4b-5a69-4788-9a1b-0c2d3e4f5a6b";
const OTHER = "9a8b7c6d-5e4f-4321-8fed-cba987654321";

function message(id: string, createdAt: string, body = "Chào cả nhà"): Message {
  return { id, matchId: MATCH, senderId: PLAYER, body, createdAt };
}

function form(entries: [string, string][]): FormData {
  const data = new FormData();
  for (const [name, value] of entries) data.append(name, value);
  return data;
}

describe("checkMessage", () => {
  it("accepts exactly 2000 characters and refuses 2001, as the API counts them (D-21)", () => {
    expect(checkMessage("a".repeat(2000))).toBeNull();
    expect(checkMessage("a".repeat(2001))).toBe("Tin nhắn dài tối đa 2.000 ký tự.");
  });

  it("counts an emoji as one character, like the API's runes", () => {
    expect(checkMessage("🏸".repeat(2000))).toBeNull();
  });

  it("refuses a message of spaces: the API trims before checking", () => {
    expect(checkMessage("   \n ")).toBe("Viết tin nhắn trước khi gửi.");
  });
});

describe("canWrite", () => {
  const base = {
    isHost: false,
    participationStatus: "JOINED",
    matchStatus: "OPEN",
    endAt: "2026-12-10T14:00:00Z",
    now: new Date("2026-12-10T10:00:00Z"),
  };

  it("lets a joined player and the Host write", () => {
    expect(canWrite(base)).toBe(true);
    expect(canWrite({ ...base, isHost: true, participationStatus: null })).toBe(true);
  });

  it("keeps someone who left reading only", () => {
    expect(canWrite({ ...base, participationStatus: "CANCELLED" })).toBe(false);
  });

  it("closes writing on a cancelled match and 7 days after the end", () => {
    expect(canWrite({ ...base, matchStatus: "CANCELLED" })).toBe(false);
    expect(canWrite({ ...base, now: new Date("2026-12-17T14:00:01Z") })).toBe(false);
  });
});

describe("mergeMessages", () => {
  it("keeps each message once, oldest first, when a poll overlaps the page already shown", () => {
    const older = [message("a", "2026-12-08T10:00:00Z"), message("b", "2026-12-08T10:01:00Z")];
    const polled = [message("b", "2026-12-08T10:01:00Z"), message("c", "2026-12-08T10:02:00Z")];
    expect(mergeMessages(older, polled).map((item) => item.id)).toEqual(["a", "b", "c"]);
  });

  it("orders messages written in the same instant by id, as the API's cursor does", () => {
    expect(mergeMessages([message("z", "2026-12-08T10:00:00Z"), message("m", "2026-12-08T10:00:00Z")]).map((item) => item.id)).toEqual([
      "m",
      "z",
    ]);
  });
});

describe("dayLabel and byDay", () => {
  const now = new Date("2026-12-08T03:00:00Z"); // 10:00 in Vietnam

  it("names days on the venue's calendar, not UTC's", () => {
    // 23:30 UTC on the 7th is 06:30 on the 8th in Vietnam: today there.
    expect(dayLabel("2026-12-07T23:30:00Z", ZONE, now)).toBe("Hôm nay");
    expect(dayLabel("2026-12-07T03:00:00Z", ZONE, now)).toBe("Hôm qua");
    expect(dayLabel("2026-12-05T03:00:00Z", ZONE, now)).toMatch(/^Thứ Bảy, 05\/12$/);
  });

  it("starts a new group only when the day changes", () => {
    const groups = byDay(
      [message("a", "2026-12-07T03:00:00Z"), message("b", "2026-12-08T01:00:00Z"), message("c", "2026-12-08T02:00:00Z")],
      ZONE,
      now,
    );
    expect(groups.map((group) => [group.day, group.messages.length])).toEqual([
      ["Hôm qua", 1],
      ["Hôm nay", 2],
    ]);
  });
});

describe("readReport", () => {
  const valid: [string, string][] = [
    ["subjectType", "MESSAGE"],
    ["subjectId", MATCH],
    ["targetActorId", PLAYER],
    ["reason", "SPAM"],
    ["description", "  Gửi quảng cáo bán vợt.  "],
  ];

  it("sends only the fields a reporter may set, trimmed", () => {
    expect(readReport(form(valid)).data).toEqual({
      subjectType: "MESSAGE",
      subjectId: MATCH,
      targetActorId: PLAYER,
      reason: "SPAM",
      description: "Gửi quảng cáo bán vợt.",
    });
  });

  it("asks for a reason and what happened: the Admin cannot act on a bare flag", () => {
    const { errors } = readReport(
      form([
        ["subjectType", "USER"],
        ["subjectId", MATCH],
      ]),
    );
    expect(errors.reason).toBe("Chọn một lý do.");
    expect(errors.description).toMatch(/Kể ngắn gọn/);
  });

  it("refuses a subject the web never offers", () => {
    expect(readReport(form([...valid.slice(1), ["subjectType", "PAYMENT"]])).errors.form).toBeDefined();
  });
});

describe("attendancePhase", () => {
  const start = "2026-12-10T12:00:00Z";
  const end = "2026-12-10T14:00:00Z";

  it("opens 30 minutes before the start and closes 24 hours after the end, like the API", () => {
    expect(attendancePhase(start, end, new Date("2026-12-10T11:29:59Z"))).toBe("before");
    expect(attendancePhase(start, end, new Date("2026-12-10T11:30:00Z"))).toBe("open");
    expect(attendancePhase(start, end, new Date("2026-12-11T14:00:00Z"))).toBe("open");
    expect(attendancePhase(start, end, new Date("2026-12-11T14:00:01Z"))).toBe("closed");
  });
});

describe("readReview", () => {
  it("sends one review per judged player, each with the same answers about the match", () => {
    const { reviews, errors } = readReview(
      form([
        ["matchQuality", "4"],
        ["hostRating", "5"],
        [`skill-${PLAYER}`, "AS_EXPECTED"],
        [`tags-${PLAYER}`, "FRIENDLY"],
        [`tags-${PLAYER}`, "BOGUS"],
      ]),
      [PLAYER, OTHER],
    );
    expect(errors).toEqual({});
    expect(reviews).toEqual([{ targetPlayerId: PLAYER, matchQuality: 4, hostRating: 5, skillFeedback: "AS_EXPECTED", tags: ["FRIENDLY"] }]);
  });

  it("does not turn tags alone into a review: the level is what the review is for", () => {
    const { reviews, errors } = readReview(
      form([
        ["matchQuality", "4"],
        ["hostRating", "4"],
        [`tags-${OTHER}`, "FAIR"],
      ]),
      [OTHER],
    );
    expect(reviews).toEqual([]);
    expect(errors[`skill-${OTHER}`]).toMatch(/Chọn nhận xét về trình độ/);
  });

  it("asks for both answers about the match and at least one player", () => {
    const { errors } = readReview(form([]), [PLAYER]);
    expect(errors).toMatchObject({ matchQuality: "Chọn một mức.", hostRating: "Chọn một mức." });
    expect(errors.players).toBeDefined();
  });
});
