import type { components } from "@/lib/api/schema";
import type { Option } from "@/lib/players/labels";

/*
 * After the match (plan F9): attendance, then reviews. The windows mirror the API's
 * (matches.RecordAttendance, SubmitReview); the API keeps the final word.
 */

export type ReviewRequest = components["schemas"]["ReviewRequest"];
export type SkillFeedback = ReviewRequest["skillFeedback"];
export type ReviewTag = NonNullable<ReviewRequest["tags"]>[number];

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/** The Host marks attendance from 30 minutes before the start until 24 hours after the end. */
export function attendanceWindow(startAt: string, endAt: string): { opensAt: string; closesAt: string } {
  return {
    opensAt: new Date(new Date(startAt).getTime() - 30 * MINUTE).toISOString(),
    closesAt: new Date(new Date(endAt).getTime() + 24 * HOUR).toISOString(),
  };
}

export function attendancePhase(startAt: string, endAt: string, now: Date): "before" | "open" | "closed" {
  const { opensAt, closesAt } = attendanceWindow(startAt, endAt);
  if (now.getTime() < new Date(opensAt).getTime()) return "before";
  return now.getTime() > new Date(closesAt).getTime() ? "closed" : "open";
}

/** A match is completed by the API 24 hours after its end; reviews open then. */
export function reviewsOpenAt(endAt: string): string {
  return new Date(new Date(endAt).getTime() + 24 * HOUR).toISOString();
}

/** One scale for both questions, in words: a number alone means different things to different people. */
export const SCALE: Option<"1" | "2" | "3" | "4" | "5">[] = [
  { value: "5", label: "Rất tốt" },
  { value: "4", label: "Tốt" },
  { value: "3", label: "Bình thường" },
  { value: "2", label: "Chưa tốt" },
  { value: "1", label: "Tệ" },
];

export const SKILL_FEEDBACK: Option<SkillFeedback>[] = [
  { value: "AS_EXPECTED", label: "Đúng như hồ sơ" },
  { value: "STRONGER_THAN_PROFILE", label: "Mạnh hơn hồ sơ" },
  { value: "LOWER_THAN_PROFILE", label: "Yếu hơn hồ sơ" },
];

export const REVIEW_TAGS: Option<ReviewTag>[] = [
  { value: "FRIENDLY", label: "Thân thiện" },
  { value: "FAIR", label: "Chơi đẹp" },
  { value: "ON_TIME", label: "Đúng giờ" },
  { value: "GOOD_SKILL_MATCH", label: "Hợp trình độ" },
  { value: "COMPETITIVE", label: "Máu thi đấu" },
];

const FEEDBACK = new Set<string>(SKILL_FEEDBACK.map((option) => option.value));
const TAGS = new Set<string>(REVIEW_TAGS.map((option) => option.value));

type Read = { reviews: ReviewRequest[]; errors: Record<string, string> };

/**
 * The review form: two questions about the match, then a block per player not yet reviewed. A
 * player is reviewed when their level is judged; tags alone are not a review. One request per
 * player, all carrying the same two answers about the match.
 */
export function readReview(formData: FormData, targets: readonly string[]): Read {
  const one = (name: string) => {
    const value = formData.get(name);
    return typeof value === "string" ? value : "";
  };
  const score = (name: string) => {
    const value = Number(one(name));
    return Number.isInteger(value) && value >= 1 && value <= 5 ? value : null;
  };
  const errors: Record<string, string> = {};
  const matchQuality = score("matchQuality");
  const hostRating = score("hostRating");
  if (matchQuality === null) errors.matchQuality = "Chọn một mức.";
  if (hostRating === null) errors.hostRating = "Chọn một mức.";

  const reviews: ReviewRequest[] = [];
  for (const target of targets) {
    const skill = one(`skill-${target}`);
    const tags = formData.getAll(`tags-${target}`).filter((tag): tag is ReviewTag => typeof tag === "string" && TAGS.has(tag));
    if (!skill) {
      if (tags.length > 0) errors[`skill-${target}`] = "Chọn nhận xét về trình độ, hoặc bỏ các nhãn đã chọn.";
      continue;
    }
    if (!FEEDBACK.has(skill)) {
      errors[`skill-${target}`] = "Chọn một nhận xét.";
      continue;
    }
    reviews.push({
      targetPlayerId: target,
      matchQuality: matchQuality ?? 0,
      hostRating: hostRating ?? 0,
      skillFeedback: skill as SkillFeedback,
      tags,
    });
  }
  if (reviews.length === 0 && Object.keys(errors).every((name) => !name.startsWith("skill-"))) {
    errors.players = "Nhận xét trình độ của ít nhất một người chơi.";
  }
  return Object.keys(errors).length > 0 ? { reviews: [], errors } : { reviews, errors };
}
