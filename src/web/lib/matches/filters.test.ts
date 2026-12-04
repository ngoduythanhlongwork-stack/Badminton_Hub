import { describe, expect, test } from "vitest";
import { activeFilterCount, matchesHref, parseFilters, timeRanges, toApiQuery, currentWhens } from "./filters";

// 2026-12-03 is a Thursday. 20:00 UTC is already Friday 03:00 in Vietnam: the calendar is Vietnam's.
const thursdayEvening = new Date("2026-12-03T12:00:00Z");
const fridayInVietnam = new Date("2026-12-03T20:00:00Z");

describe("parseFilters", () => {
  test("keeps the OpenAPI names and valid values", () => {
    expect(
      parseFilters({
        area: " Quận 10 ",
        format: "DOUBLES",
        minLevel: "2",
        maxLevel: "4",
        maxCostMinor: "100000",
        from: "2026-12-05",
        to: "2026-12-06",
      }),
    ).toEqual({
      area: "Quận 10",
      format: "DOUBLES",
      minLevel: 2,
      maxLevel: 4,
      maxCostMinor: 100000,
      from: "2026-12-05",
      to: "2026-12-06",
    });
  });

  test("drops what the API would refuse instead of failing the page", () => {
    expect(
      parseFilters({
        format: "TRIPLES",
        minLevel: "0",
        maxLevel: "7",
        maxCostMinor: "-5",
        from: "2026-02-30",
        to: "tomorrow",
      }),
    ).toEqual({});
    // Month 13 and day 32 are not dates; a far year would become an instant the API refuses. None may crash the page.
    expect(parseFilters({ from: "2026-13-01", to: "2026-12-32" })).toEqual({});
    expect(parseFilters({ from: "2026-00-10", to: "9999-12-31" })).toEqual({});
    // A reversed level range is the same range, not a mistake worth losing both choices over.
    expect(parseFilters({ minLevel: "5", maxLevel: "2" })).toEqual({
      minLevel: 2,
      maxLevel: 5,
    });
    expect(parseFilters({ area: ["Quận 1", "Quận 3"] })).toEqual({
      area: "Quận 1",
    });
  });

  test("an end date before the start date is ignored", () => {
    expect(parseFilters({ from: "2026-12-06", to: "2026-12-05" })).toEqual({
      from: "2026-12-06",
    });
  });
});

describe("toApiQuery", () => {
  test("dates are whole days on the Vietnamese calendar, the end exclusive", () => {
    expect(toApiQuery({ from: "2026-12-05", to: "2026-12-06" })).toEqual({
      from: "2026-12-04T17:00:00.000Z",
      to: "2026-12-06T17:00:00.000Z",
    });
  });

  test("passes the other filters through unchanged", () => {
    expect(
      toApiQuery({
        area: "Quận 10",
        format: "MIXED",
        minLevel: 3,
        maxLevel: 3,
        maxCostMinor: 0,
      }),
    ).toEqual({
      area: "Quận 10",
      format: "MIXED",
      minLevel: 3,
      maxLevel: 3,
      maxCostMinor: 0,
    });
  });
});

describe("timeRanges", () => {
  test("today, tomorrow and the coming weekend from a weekday", () => {
    expect(timeRanges(thursdayEvening)).toEqual({
      today: { from: "2026-12-03", to: "2026-12-03" },
      tomorrow: { from: "2026-12-04", to: "2026-12-04" },
      weekend: { from: "2026-12-05", to: "2026-12-06" },
    });
  });

  test("uses Vietnam's date even when UTC is still the day before", () => {
    expect(timeRanges(fridayInVietnam).today).toEqual({
      from: "2026-12-04",
      to: "2026-12-04",
    });
  });

  test("on Saturday the weekend is today and Sunday; on Sunday just today", () => {
    expect(timeRanges(new Date("2026-12-05T03:00:00Z")).weekend).toEqual({
      from: "2026-12-05",
      to: "2026-12-06",
    });
    expect(timeRanges(new Date("2026-12-06T03:00:00Z")).weekend).toEqual({
      from: "2026-12-06",
      to: "2026-12-06",
    });
  });

  test("the time chip that matches the URL is the active one", () => {
    expect(currentWhens({ from: "2026-12-04", to: "2026-12-04" }, thursdayEvening)).toEqual(["tomorrow"]);
    expect(currentWhens({}, thursdayEvening)).toEqual(["all"]);
    expect(currentWhens({ from: "2026-12-10" }, thursdayEvening)).toEqual([]);
  });

  test("on Sunday the weekend chip is pressed too, not only Hôm nay", () => {
    const sunday = new Date("2026-12-06T03:00:00Z");
    expect(currentWhens({ from: "2026-12-06", to: "2026-12-06" }, sunday)).toEqual(["today", "weekend"]);
  });
});

describe("matchesHref and activeFilterCount", () => {
  test("links keep the other filters and drop cleared ones", () => {
    expect(matchesHref({ area: "Quận 10", format: "DOUBLES" }, { format: undefined, from: "2026-12-05", to: "2026-12-05" })).toBe(
      "/matches?from=2026-12-05&to=2026-12-05&area=Qu%E1%BA%ADn+10",
    );
    expect(matchesHref({}, {})).toBe("/matches");
  });

  test("counts the panel's filters, not the time chips; a level range counts once", () => {
    expect(
      activeFilterCount({
        from: "2026-12-05",
        area: "Quận 1",
        minLevel: 2,
        maxLevel: 4,
        maxCostMinor: 0,
      }),
    ).toBe(3);
  });
});
