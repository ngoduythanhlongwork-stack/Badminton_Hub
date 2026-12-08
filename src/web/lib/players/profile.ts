import type { components } from "@/lib/api/schema";
import { presetOf } from "./avatars";
import {
  EXPERIENCES,
  FORMATS,
  GENDERS,
  PLAY_STYLES,
  SKILL_LEVELS,
  USUAL_PERIODS,
  type Option,
} from "./labels";

/*
 * Onboarding and profile rules shared by the forms (to answer early) and the Server Actions (to
 * check again before calling the API). The API stays the authority (PLAYERS PL-01, D-10).
 */

export type OwnerProfile = components["schemas"]["OwnerProfile"];
export type OnboardingDraft = components["schemas"]["OnboardingRequest"];
export type FieldErrors = Record<string, string>;

export const DISPLAY_NAME_MAX = 100;
export const AREA_MAX = 120;
/** D-10: age is counted by the calendar in Vietnam, whatever the server's or the browser's zone. */
const ELIGIBILITY_TIME_ZONE = "Asia/Ho_Chi_Minh";

export const STEPS = [
  { step: 1, title: "Về bạn" },
  { step: 2, title: "Trình độ" },
  { step: 3, title: "Cách bạn chơi" },
  { step: 4, title: "Xem lại" },
] as const;
export type StepNumber = (typeof STEPS)[number]["step"];

/** Where a returning player resumes: the first step with a required answer missing (PL-AC02). */
export function firstIncompleteStep(profile: OwnerProfile): StepNumber {
  if (!profile.displayName || !profile.dateOfBirth) return 1;
  if (!profile.experience || !profile.skillLevel) return 2;
  if (!profile.preferredFormats?.length || !profile.playStyles?.length || !profile.usualPeriods?.length || !profile.regularArea) return 3;
  return 4;
}

/** The step in the URL, if the player may be there: going back is fine, skipping ahead past a gap is not. */
export function stepToShow(requested: string | undefined, profile: OwnerProfile): StepNumber {
  const furthest = firstIncompleteStep(profile);
  const wanted = Number(requested);
  return Number.isInteger(wanted) && wanted >= 1 && wanted <= furthest ? (wanted as StepNumber) : furthest;
}

export function onboardingUrl(step: StepNumber, next: string | null): string {
  const query = new URLSearchParams({ step: String(step) });
  if (next) query.set("next", next);
  return `/onboarding?${query}`;
}

/** PUT /me/onboarding takes a full snapshot (an omitted field is cleared), so every save starts from this. */
export function toDraft(profile: OwnerProfile): OnboardingDraft {
  return {
    displayName: profile.displayName,
    avatarUrl: profile.avatarUrl,
    dateOfBirth: profile.dateOfBirth,
    gender: profile.gender,
    experience: profile.experience,
    skillLevel: profile.skillLevel,
    preferredFormats: profile.preferredFormats,
    playStyles: profile.playStyles,
    usualPeriods: profile.usualPeriods,
    regularArea: profile.regularArea,
  };
}

function characters(value: string): number {
  return [...value].length;
}

export function displayNameProblem(value: string): string | null {
  const name = value.trim();
  if (!name) return "Nhập tên hiển thị.";
  if (characters(name) > DISPLAY_NAME_MAX) return `Tên hiển thị tối đa ${DISPLAY_NAME_MAX} ký tự.`;
  return null;
}

export function areaProblem(value: string): string | null {
  const area = value.trim();
  if (!area) return "Nhập khu vực bạn hay chơi.";
  if (characters(area) > AREA_MAX) return `Khu vực tối đa ${AREA_MAX} ký tự.`;
  return null;
}

function calendarToday(now: Date): string {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", { timeZone: ELIGIBILITY_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

function isoDate(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** 18 or older on today's date in Vietnam. Born 29 February: eligible on 1 March in a non-leap year (D-10). */
export function isAdult(dateOfBirth: string, now: Date): boolean {
  const [year, month, day] = dateOfBirth.split("-").map(Number);
  // Date.UTC rolls 29 February into 1 March when the year has no leap day.
  const eligible = new Date(Date.UTC(year + 18, month - 1, day));
  return isoDate(eligible.getUTCFullYear(), eligible.getUTCMonth() + 1, eligible.getUTCDate()) <= calendarToday(now);
}

export const UNDERAGE = "Badminton Hub hiện chỉ dành cho người từ 18 tuổi trở lên.";

/** Day, month and year as typed into three boxes → "YYYY-MM-DD", or what to fix. */
export function parseDateOfBirth(day: string, month: string, year: string, now: Date): { value: string | null; problem: string | null } {
  const parts = [day, month, year].map((part) => part.trim());
  if (parts.every((part) => part === "")) return { value: null, problem: "Nhập ngày sinh." };
  if (!parts.every((part) => /^\d+$/.test(part)) || parts[2].length !== 4) {
    return { value: null, problem: "Nhập ngày, tháng và năm bằng số, ví dụ 15 / 8 / 1995." };
  }
  const [d, m, y] = parts.map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  if (m < 1 || m > 12 || date.getUTCDate() !== d || date.getUTCMonth() !== m - 1) {
    return { value: null, problem: "Ngày này không có trong lịch. Kiểm tra lại ngày và tháng." };
  }
  const value = isoDate(y, m, d);
  if (y < 1900 || value > calendarToday(now)) return { value: null, problem: "Kiểm tra lại năm sinh." };
  if (!isAdult(value, now)) return { value, problem: UNDERAGE };
  return { value, problem: null };
}

export function splitDate(value: string | null | undefined): { day: string; month: string; year: string } {
  if (!value) return { day: "", month: "", year: "" };
  const [year, month, day] = value.split("-");
  return { day: String(Number(day)), month: String(Number(month)), year };
}

function text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

function one<T extends string>(formData: FormData, name: string, options: Option<T>[]): T | null {
  const value = text(formData, name);
  return options.find((option) => option.value === value)?.value ?? null;
}

function many<T extends string>(formData: FormData, name: string, options: Option<T>[]): T[] {
  const chosen = new Set(formData.getAll(name));
  return options.filter((option) => chosen.has(option.value)).map((option) => option.value);
}

type Section = { patch: Partial<OnboardingDraft>; errors: FieldErrors };

function collect(entries: Record<string, string | null>): FieldErrors {
  return Object.fromEntries(Object.entries(entries).filter((entry): entry is [string, string] => entry[1] !== null));
}

/** Step 1. With `dateOfBirthLocked` (after onboarding) the date is not read: the API refuses to change it. */
export function readAbout(formData: FormData, now: Date, options: { dateOfBirthLocked?: boolean } = {}): Section {
  const displayName = text(formData, "displayName").trim();
  const gender = one(formData, "gender", GENDERS);
  const patch: Partial<OnboardingDraft> = { displayName, gender };
  let dateProblem: string | null = null;
  if (!options.dateOfBirthLocked) {
    const date = parseDateOfBirth(text(formData, "dobDay"), text(formData, "dobMonth"), text(formData, "dobYear"), now);
    dateProblem = date.problem;
    patch.dateOfBirth = date.value;
  }
  return { patch, errors: collect({ displayName: displayNameProblem(displayName), dateOfBirth: dateProblem }) };
}

/** Step 2. */
export function readLevel(formData: FormData): Section {
  const experience = one(formData, "experience", EXPERIENCES);
  const skillLevel = one(formData, "skillLevel", SKILL_LEVELS);
  return {
    patch: { experience, skillLevel },
    errors: collect({
      experience: experience ? null : "Chọn thời gian bạn đã chơi cầu lông.",
      skillLevel: skillLevel ? null : "Chọn trình độ gần nhất với bạn.",
    }),
  };
}

/** Step 3. */
export function readPlay(formData: FormData): Section {
  const preferredFormats = many(formData, "formats", FORMATS);
  const playStyles = many(formData, "styles", PLAY_STYLES);
  const usualPeriods = many(formData, "periods", USUAL_PERIODS);
  const regularArea = text(formData, "area").trim();
  return {
    patch: { preferredFormats, playStyles, usualPeriods, regularArea },
    errors: collect({
      formats: preferredFormats.length ? null : "Chọn ít nhất một thể thức.",
      styles: playStyles.length ? null : "Chọn ít nhất một kiểu chơi.",
      periods: usualPeriods.length ? null : "Chọn ít nhất một buổi.",
      area: areaProblem(regularArea),
    }),
  };
}

export function readStep(step: StepNumber, formData: FormData, now: Date): Section {
  if (step === 1) return readAbout(formData, now);
  if (step === 2) return readLevel(formData);
  if (step === 3) return readPlay(formData);
  return { patch: {}, errors: {} };
}

/** The whole profile at once, for editing after onboarding. The date of birth stays as it is. */
/**
 * What others see beyond the facts (editor only): a drawn avatar or the initials (D-27), and whether
 * earned badges show on the public profile (D-26). The API keeps badgesPublic when it is omitted, so
 * the editor always sends it.
 */
export function readShowcase(formData: FormData): Section {
  return {
    patch: { avatarUrl: presetOf(text(formData, "avatar")), badgesPublic: formData.get("badgesPublic") === "on" },
    errors: {},
  };
}

export function readProfileEdit(formData: FormData, now: Date): Section {
  const sections = [
    readAbout(formData, now, { dateOfBirthLocked: true }),
    readLevel(formData),
    readPlay(formData),
    readShowcase(formData),
  ];
  return {
    patch: Object.assign({}, ...sections.map((section) => section.patch)),
    errors: Object.assign({}, ...sections.map((section) => section.errors)),
  };
}
