import { describe, expect, test } from "vitest";
import { initials, labelsOf, FORMATS } from "./labels";
import {
  firstIncompleteStep,
  isAdult,
  parseDateOfBirth,
  readAbout,
  readPlay,
  readProfileEdit,
  stepToShow,
  toDraft,
  UNDERAGE,
  type OwnerProfile,
} from "./profile";

function profile(overrides: Partial<OwnerProfile> = {}): OwnerProfile {
  return {
    accountId: "00000000-0000-4000-8000-000000000001",
    status: "IN_PROGRESS",
    displayName: null,
    avatarUrl: null,
    dateOfBirth: null,
    gender: null,
    experience: null,
    skillLevel: null,
    preferredFormats: null,
    playStyles: null,
    usualPeriods: null,
    regularArea: null,
    badgesPublic: false,
    skillConfidence: "NEW",
    reliability: "NEW",
    matchCount: 0,
    completedAt: null,
    updatedAt: "2026-12-04T00:00:00Z",
    ...overrides,
  };
}

const complete = profile({
  displayName: "Nguyễn An",
  dateOfBirth: "1995-08-15",
  experience: "1_TO_3_YEARS",
  skillLevel: "INTERMEDIATE",
  preferredFormats: ["DOUBLES"],
  playStyles: ["SOCIAL"],
  usualPeriods: ["EVENING"],
  regularArea: "Quận 10",
});

function form(entries: [string, string][]): FormData {
  const data = new FormData();
  for (const [name, value] of entries) data.append(name, value);
  return data;
}

const NOW = new Date("2026-12-04T05:00:00Z");

describe("resuming onboarding (PL-AC02)", () => {
  test("a returning player lands on the first step that still misses a required answer", () => {
    expect(firstIncompleteStep(profile())).toBe(1);
    expect(firstIncompleteStep(profile({ displayName: "An", dateOfBirth: "1995-08-15" }))).toBe(2);
    expect(firstIncompleteStep({ ...complete, regularArea: null })).toBe(3);
    // An empty list is as missing as null: the API refuses to complete without one of each.
    expect(firstIncompleteStep({ ...complete, playStyles: [] })).toBe(3);
    expect(firstIncompleteStep(complete)).toBe(4);
  });

  test("the URL may go back to an answered step but not skip past a gap", () => {
    const atStep2 = profile({ displayName: "An", dateOfBirth: "1995-08-15" });
    expect(stepToShow("1", atStep2)).toBe(1);
    expect(stepToShow("3", atStep2)).toBe(2);
    expect(stepToShow("abc", atStep2)).toBe(2);
    expect(stepToShow(undefined, complete)).toBe(4);
  });

  test("a save sends every answered field, because the API clears what a snapshot omits", () => {
    const draft = toDraft(complete);
    expect(draft).toMatchObject({ displayName: "Nguyễn An", dateOfBirth: "1995-08-15", regularArea: "Quận 10", usualPeriods: ["EVENING"] });
    expect(Object.keys(draft)).not.toContain("status");
  });
});

describe("age is counted on the Vietnamese calendar (D-10)", () => {
  test("someone turning 18 today in Vietnam is eligible even while it is still yesterday in UTC", () => {
    // 2026-10-04T17:30Z is 00:30 on 5 October in Asia/Ho_Chi_Minh.
    expect(isAdult("2008-10-05", new Date("2026-10-04T17:30:00Z"))).toBe(true);
    expect(isAdult("2008-10-05", new Date("2026-10-04T16:30:00Z"))).toBe(false);
  });

  test("born on 29 February: eligible on 1 March of a non-leap year, not on 28 February", () => {
    expect(isAdult("2008-02-29", new Date("2026-02-28T05:00:00Z"))).toBe(false);
    expect(isAdult("2008-02-29", new Date("2026-03-01T05:00:00Z"))).toBe(true);
  });
});

describe("date of birth typed in three boxes", () => {
  test.each([
    [["", "", ""], "Nhập ngày sinh."],
    [["15", "8", "95"], "Nhập ngày, tháng và năm bằng số, ví dụ 15 / 8 / 1995."],
    [["mười", "8", "1995"], "Nhập ngày, tháng và năm bằng số, ví dụ 15 / 8 / 1995."],
    [["31", "2", "1995"], "Ngày này không có trong lịch. Kiểm tra lại ngày và tháng."],
    [["1", "13", "1995"], "Ngày này không có trong lịch. Kiểm tra lại ngày và tháng."],
    [["1", "1", "2030"], "Kiểm tra lại năm sinh."],
    [["5", "12", "2008"], UNDERAGE],
  ])("%j → %s", ([day, month, year], problem) => {
    expect(parseDateOfBirth(day, month, year, NOW).problem).toBe(problem);
  });

  test("a valid adult date becomes the API's YYYY-MM-DD", () => {
    expect(parseDateOfBirth("4", "12", "2008", NOW)).toEqual({ value: "2008-12-04", problem: null });
    expect(parseDateOfBirth(" 15 ", "08", "1995", NOW)).toEqual({ value: "1995-08-15", problem: null });
  });
});

describe("step answers", () => {
  test("a Vietnamese name is limited by characters, as the database counts, not by bytes", () => {
    const hundred = "Ằ".repeat(100);
    const ok = readAbout(form([["displayName", hundred], ["dobDay", "15"], ["dobMonth", "8"], ["dobYear", "1995"]]), NOW);
    expect(ok.errors).toEqual({});
    const tooLong = readAbout(form([["displayName", hundred + "a"], ["dobDay", "15"], ["dobMonth", "8"], ["dobYear", "1995"]]), NOW);
    expect(tooLong.errors.displayName).toBe("Tên hiển thị tối đa 100 ký tự.");
  });

  test("gender is optional and an unknown value is dropped, not sent", () => {
    const about = readAbout(form([["displayName", "An"], ["gender", "OTHER"], ["dobDay", "15"], ["dobMonth", "8"], ["dobYear", "1995"]]), NOW);
    expect(about.errors).toEqual({});
    expect(about.patch.gender).toBeNull();
  });

  test("how you play needs at least one format, style and period, and an area", () => {
    const empty = readPlay(form([["area", "  "]]));
    expect(Object.keys(empty.errors).sort()).toEqual(["area", "formats", "periods", "styles"]);
    const filled = readPlay(form([["formats", "MIXED"], ["formats", "DOUBLES"], ["formats", "TENNIS"], ["styles", "SOCIAL"], ["periods", "EVENING"], ["area", " Quận 10 "]]));
    expect(filled.errors).toEqual({});
    // Catalogue order, unknown values dropped, area trimmed.
    expect(filled.patch).toEqual({ preferredFormats: ["DOUBLES", "MIXED"], playStyles: ["SOCIAL"], usualPeriods: ["EVENING"], regularArea: "Quận 10" });
  });

  test("editing after onboarding never sends a date of birth (the API refuses to change it)", () => {
    const edit = readProfileEdit(
      form([["displayName", "An"], ["dobDay", "1"], ["dobMonth", "1"], ["dobYear", "2015"], ["experience", "3_PLUS_YEARS"], ["skillLevel", "ADVANCED"], ["formats", "SINGLES"], ["styles", "TRAINING"], ["periods", "MORNING"], ["area", "Quận 1"]]),
      NOW,
    );
    expect(edit.errors).toEqual({});
    expect(edit.patch).not.toHaveProperty("dateOfBirth");
  });

  // The API keeps badgesPublic when it is left out (D-26), so an unticked box must be sent as false,
  // or a player could never hide their badges again.
  test("the editor always sends the badge choice, and only a known drawn avatar", () => {
    const base: [string, string][] = [
      ["displayName", "An"],
      ["experience", "3_PLUS_YEARS"],
      ["skillLevel", "ADVANCED"],
      ["formats", "SINGLES"],
      ["styles", "TRAINING"],
      ["periods", "MORNING"],
      ["area", "Quận 1"],
    ];
    expect(readProfileEdit(form(base), NOW).patch).toMatchObject({ avatarUrl: null, badgesPublic: false });
    expect(readProfileEdit(form([...base, ["avatar", "preset:shoe"], ["badgesPublic", "on"]]), NOW).patch).toMatchObject({
      avatarUrl: "preset:shoe",
      badgesPublic: true,
    });
    // An unknown code (an old client, a hand-edited form) falls back to the initials instead of failing the save.
    expect(readProfileEdit(form([...base, ["avatar", "https://example.com/me.png"]]), NOW).patch).toMatchObject({ avatarUrl: null });
  });
});

describe("labels", () => {
  test("lists follow the catalogue order and the avatar takes first and last initials", () => {
    expect(labelsOf(FORMATS, ["MIXED", "SINGLES"])).toBe("Đánh đơn, Đôi nam nữ");
    expect(initials("  nguyễn văn ánh ")).toBe("NÁ");
    expect(initials("An")).toBe("A");
    expect(initials("")).toBe("?");
  });
});
