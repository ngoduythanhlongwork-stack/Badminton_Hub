import type { GameFormat } from "@/lib/players/labels";

/*
 * Match search filters live in the URL so a search can be shared and the back button works (plan F5).
 * Parameter names are the API's (GET /matches). `from` and `to` are calendar dates in the URL
 * ("2026-12-05", `to` inclusive) on the Vietnamese calendar; the API gets them as instants.
 * Anything the API would refuse is dropped here, so a hand-edited link still shows matches.
 */

export type MatchFilters = {
  from?: string;
  to?: string;
  area?: string;
  format?: GameFormat;
  minLevel?: number;
  maxLevel?: number;
  maxCostMinor?: number;
};

export type When = "today" | "tomorrow" | "weekend" | "all";

type Params = Record<string, string | string[] | undefined>;

const FORMATS: readonly GameFormat[] = ["SINGLES", "DOUBLES", "MIXED"];
/** Vietnam has kept UTC+7 without daylight saving since 1975, so a calendar day is a fixed UTC window. */
const VIETNAM_OFFSET = "+07:00";
const DAY_MS = 86_400_000;
const AREA_MAX = 120;
const COST_MAX = 100_000_000;

function first(value: string | string[] | undefined): string | undefined {
  return (Array.isArray(value) ? value[0] : value)?.trim() || undefined;
}

function isDate(value: string | undefined): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const year = Number(value.slice(0, 4));
  // Month 13 or day 32 is an Invalid Date (toISOString would throw); far years make instants the API refuses.
  if (year < 2000 || year > 2100) return false;
  const date = new Date(`${value}T00:00:00Z`);
  // Round-trip catches 30 February and the like.
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

function intIn(value: string | undefined, min: number, max: number): number | undefined {
  if (!value || !/^\d+$/.test(value)) return undefined;
  const number = Number(value);
  return number >= min && number <= max ? number : undefined;
}

export function parseFilters(params: Params): MatchFilters {
  const filters: MatchFilters = {};
  const from = first(params.from);
  const to = first(params.to);
  if (isDate(from)) filters.from = from;
  if (isDate(to) && !(filters.from && to < filters.from)) filters.to = to;
  const area = first(params.area);
  if (area && area.length <= AREA_MAX) filters.area = area;
  const format = first(params.format);
  if (FORMATS.includes(format as GameFormat)) filters.format = format as GameFormat;
  const minLevel = intIn(first(params.minLevel), 1, 6);
  const maxLevel = intIn(first(params.maxLevel), 1, 6);
  // "From Khá to Mới chơi" means the same range as the other way round; keep it rather than drop both.
  const [low, high] = minLevel && maxLevel && minLevel > maxLevel ? [maxLevel, minLevel] : [minLevel, maxLevel];
  if (low) filters.minLevel = low;
  if (high) filters.maxLevel = high;
  const maxCostMinor = intIn(first(params.maxCostMinor), 0, COST_MAX);
  if (maxCostMinor !== undefined) filters.maxCostMinor = maxCostMinor;
  return filters;
}

function startOfDay(date: string): Date {
  return new Date(`${date}T00:00:00${VIETNAM_OFFSET}`);
}

/** The query for GET /api/v1/matches: dates become the UTC instants that bound those Vietnamese days. */
export function toApiQuery(filters: MatchFilters) {
  const { from, to, ...rest } = filters;
  return {
    ...(from ? { from: startOfDay(from).toISOString() } : {}),
    ...(to ? { to: new Date(startOfDay(to).getTime() + DAY_MS).toISOString() } : {}),
    ...rest,
  };
}

/** "2026-12-05" for an instant, read on the Vietnamese calendar. */
function vietnamDate(instant: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(instant);
}

function addDays(date: string, days: number): string {
  return new Date(new Date(`${date}T00:00:00Z`).getTime() + days * DAY_MS).toISOString().slice(0, 10);
}

type Range = { from: string; to: string };

/** The time chips. "Cuối tuần" is the coming Saturday and Sunday, or what is left of this one. */
export function timeRanges(now: Date): Record<Exclude<When, "all">, Range> {
  const today = vietnamDate(now);
  const weekday = new Date(`${today}T00:00:00Z`).getUTCDay();
  const saturday = weekday === 0 ? today : addDays(today, (6 - weekday + 7) % 7);
  const sunday = weekday === 0 ? today : addDays(saturday, 1);
  return {
    today: { from: today, to: today },
    tomorrow: { from: addDays(today, 1), to: addDays(today, 1) },
    weekend: { from: saturday, to: sunday },
  };
}

/**
 * The chips whose range the URL's dates match; none for a custom range. On a Sunday "Hôm nay" and
 * "Cuối tuần" are the same day, so both are pressed rather than the one the player did not tap.
 */
export function currentWhens(filters: MatchFilters, now: Date): When[] {
  if (!filters.from && !filters.to) return ["all"];
  const ranges = timeRanges(now);
  return (["today", "tomorrow", "weekend"] as const).filter((when) => ranges[when].from === filters.from && ranges[when].to === filters.to);
}

const ORDER: (keyof MatchFilters)[] = ["from", "to", "area", "format", "minLevel", "maxLevel", "maxCostMinor"];

/** The search string (without "?") for these filters, in a fixed order so equal searches share a URL. */
export function filterSearch(filters: MatchFilters): string {
  const params = new URLSearchParams();
  for (const key of ORDER) {
    const value = filters[key];
    if (value !== undefined && value !== "") params.set(key, String(value));
  }
  return params.toString();
}

/** A /matches link with some filters changed; `undefined` clears one. */
export function matchesHref(filters: MatchFilters, patch: Partial<MatchFilters>): string {
  const search = filterSearch({ ...filters, ...patch });
  return search ? `/matches?${search}` : "/matches";
}

/** How many of the panel's filters are set, for "Bộ lọc (n)". The time chips show their own state. */
export function activeFilterCount(filters: MatchFilters): number {
  return [filters.area, filters.format, filters.minLevel ?? filters.maxLevel, filters.maxCostMinor].filter((value) => value !== undefined)
    .length;
}
