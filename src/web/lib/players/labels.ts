import type { components } from "@/lib/api/schema";

/*
 * Vietnamese words for the player enums (PRD E02, D-22). The landing page already uses
 * "Trung bình", "Đánh đôi" and "Đôi nam nữ"; these keep the same words. Order is the display order.
 */

type Schemas = components["schemas"];
export type SkillLevel = Schemas["PublicPlayer"]["skillLevel"];
export type Reliability = Schemas["PublicPlayer"]["reliability"];
export type Experience = NonNullable<Schemas["OwnerProfile"]["experience"]>;
export type Gender = NonNullable<Schemas["OwnerProfile"]["gender"]>;
export type GameFormat = NonNullable<Schemas["OwnerProfile"]["preferredFormats"]>[number];
export type PlayStyle = NonNullable<Schemas["OwnerProfile"]["playStyles"]>[number];
export type UsualPeriod = NonNullable<Schemas["OwnerProfile"]["usualPeriods"]>[number];

export type Option<T extends string> = { value: T; label: string; description?: string };

/** Self-assessed (D-22). Each band says what a player can do, so people place themselves the same way. */
export const SKILL_LEVELS: Option<SkillLevel>[] = [
  { value: "BEGINNER", label: "Mới chơi", description: "Đang tập cầm vợt, phát cầu và đánh qua lưới." },
  { value: "BEGINNER_PLUS", label: "Mới chơi+", description: "Đánh qua lại được vài quả, đang tập di chuyển trên sân." },
  { value: "INTERMEDIATE", label: "Trung bình", description: "Đánh qua lại ổn định, biết luật, chơi đôi được cả trận." },
  { value: "INTERMEDIATE_PLUS", label: "Trung bình+", description: "Có đập cầu, bỏ nhỏ, chủ động chọn cú đánh trong trận." },
  { value: "ADVANCED", label: "Khá", description: "Kỹ thuật đều tay, di chuyển nhanh, thường thắng ở kèo phong trào." },
  { value: "COMPETITIVE", label: "Thi đấu", description: "Tập luyện bài bản hoặc thường đánh giải phong trào." },
];

export const EXPERIENCES: Option<Experience>[] = [
  { value: "UNDER_3_MONTHS", label: "Dưới 3 tháng" },
  { value: "3_TO_12_MONTHS", label: "3–12 tháng" },
  { value: "1_TO_3_YEARS", label: "1–3 năm" },
  { value: "3_PLUS_YEARS", label: "Trên 3 năm" },
];

export const GENDERS: Option<Gender>[] = [
  { value: "FEMALE", label: "Nữ" },
  { value: "MALE", label: "Nam" },
  { value: "NON_BINARY", label: "Phi nhị giới" },
  { value: "UNDISCLOSED", label: "Không muốn nói" },
];

export const FORMATS: Option<GameFormat>[] = [
  { value: "SINGLES", label: "Đánh đơn" },
  { value: "DOUBLES", label: "Đánh đôi" },
  { value: "MIXED", label: "Đôi nam nữ" },
];

export const PLAY_STYLES: Option<PlayStyle>[] = [
  { value: "CASUAL", label: "Thư giãn", description: "Đánh cho vui, không tính điểm gắt." },
  { value: "SOCIAL", label: "Giao lưu", description: "Gặp người mới, đổi cặp liên tục." },
  { value: "TRAINING", label: "Tập luyện", description: "Tập kỹ thuật, đánh bài, sửa lỗi." },
  { value: "COMPETITIVE", label: "Đánh cạnh tranh", description: "Tính điểm nghiêm túc, đánh hết sức." },
];

/** The hours match the recommender's periods (before 12:00, before 18:00, after), in the venue's time zone. */
export const USUAL_PERIODS: Option<UsualPeriod>[] = [
  { value: "MORNING", label: "Buổi sáng", description: "Trước 12 giờ" },
  { value: "AFTERNOON", label: "Buổi chiều", description: "12 giờ – 18 giờ" },
  { value: "EVENING", label: "Buổi tối", description: "Từ 18 giờ" },
];

/** D-22: NEW is "not enough data yet", never a bad mark. */
export const RELIABILITY: Record<Reliability, { label: string; description: string }> = {
  NEW: { label: "Người mới", description: "Chưa đủ 3 kèo để tính độ tin cậy." },
  RELIABLE: { label: "Rất đúng hẹn", description: "Có mặt đúng hẹn từ 90% số kèo gần đây." },
  GOOD: { label: "Khá đúng hẹn", description: "Có mặt đúng hẹn từ 75% đến dưới 90% số kèo gần đây." },
  NEEDS_IMPROVEMENT: { label: "Cần cải thiện", description: "Có mặt đúng hẹn dưới 75% số kèo gần đây." },
};

export function labelOf<T extends string>(options: Option<T>[], value: T | null | undefined): string | null {
  return options.find((option) => option.value === value)?.label ?? null;
}

/** "Đánh đôi, Đôi nam nữ" in the catalogue's order, whatever order the API returns. */
export function labelsOf<T extends string>(options: Option<T>[], values: readonly T[] | null | undefined): string {
  return options
    .filter((option) => values?.includes(option.value))
    .map((option) => option.label)
    .join(", ");
}

/** Up to two letters for the placeholder avatar: "Nguyễn Văn An" → "NA", "an" → "A". */
export function initials(name: string | null | undefined): string {
  const words = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  const first = [...words[0]][0];
  const last = words.length > 1 ? [...words[words.length - 1]][0] : "";
  return (first + last).toLocaleUpperCase("vi");
}
