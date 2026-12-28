import type { components } from "@/lib/api/schema";
import { parseAmount } from "@/lib/format/money";
import type { Option } from "@/lib/players/labels";
import type { AccountState } from "./labels";

/*
 * What the Admin console sends (plan F10), checked the same way in the browser and in the Server
 * Action; the API has the final word. Every change to a permission, an account's state or a case's
 * outcome carries the admin's reason, which the API keeps in its audit.
 */

type Schemas = components["schemas"];
type VenueDraft = Schemas["VenueDraftRequest"];
type Venue = Schemas["Venue"];

export const RATIONALE_MAX = 1000;
export const DECISION_MAX = 2000;

/** The admin's reason, trimmed, with what is wrong with it if anything. */
export function readRationale(raw: string, max = RATIONALE_MAX): { value: string; problem: string | null } {
  const value = raw.trim();
  if (!value) return { value, problem: "Ghi lý do: nó được lưu vào nhật ký quản trị." };
  if (value.length > max) return { value, problem: `Lý do dài tối đa ${max.toLocaleString("vi-VN")} ký tự.` };
  return { value, problem: null };
}

export type StateChoice = Exclude<AccountState, "UNVERIFIED">;

/** Worded as what the backend really does with each state, so nobody expects more from "Hạn chế". */
export const ACCOUNT_STATE_CHOICES: Option<StateChoice>[] = [
  {
    value: "ACTIVE",
    label: "Hoạt động",
    description: "Dùng mọi chức năng như bình thường. Mở khóa không khôi phục các phiên đã bị đăng xuất.",
  },
  { value: "RESTRICTED", label: "Hạn chế", description: "Chỉ chặn gửi đơn tổ chức kèo. Vẫn đăng nhập, tìm và tham gia kèo như thường." },
  { value: "SUSPENDED", label: "Khóa", description: "Đăng xuất ngay trên mọi thiết bị và không đăng nhập được cho tới khi mở khóa." },
];

export function isStateChoice(value: string): value is StateChoice {
  return ACCOUNT_STATE_CHOICES.some((choice) => choice.value === value);
}

export type AttendanceCorrection = Schemas["AttendanceCorrectionRequest"]["status"];

export const ATTENDANCE_CORRECTIONS: Option<AttendanceCorrection>[] = [
  { value: "CHECKED_IN", label: "Có mặt" },
  { value: "NO_SHOW", label: "Vắng" },
  { value: "UNKNOWN", label: "Không rõ", description: "Bỏ ghi nhận có mặt hoặc vắng của buổi này." },
];

/** IANA zones the editor offers; the pilot runs in Vietnam, the rest cover venues across the border. */
export const TIME_ZONES: Option<string>[] = [
  { value: "Asia/Ho_Chi_Minh", label: "Giờ Việt Nam (Asia/Ho_Chi_Minh)" },
  { value: "Asia/Bangkok", label: "Giờ Bangkok (Asia/Bangkok)" },
  { value: "Asia/Singapore", label: "Giờ Singapore (Asia/Singapore)" },
];

/** Price units the public venue page knows how to say (lib/venues/labels.ts). */
export const PRICE_UNITS: Option<string>[] = [
  { value: "HOUR", label: "mỗi giờ" },
  { value: "COURT_HOUR", label: "mỗi giờ một sân" },
  { value: "SESSION", label: "mỗi buổi" },
  { value: "MONTH", label: "mỗi tháng" },
];

/** Where the price came from, so a player can weigh it. */
export const PRICE_SOURCES: Option<string>[] = [
  { value: "VENUE", label: "Sân công bố" },
  { value: "PHONE", label: "Gọi điện hỏi sân" },
  { value: "VISIT", label: "Đến tận nơi" },
  // Read from a round-up article, not checked with the venue (cmd/import-venues loads these).
  { value: "LISTING", label: "Bài tổng hợp trên mạng, chưa hỏi sân" },
];

const NAME_MAX = 120;
const TEXT_MAX = 300;

function lines(raw: string): string[] {
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

/** "10,7626" or "10.7626"; null for blank, NaN for something that is not a number. */
function coordinate(raw: string): number | null {
  const text = raw.trim().replace(",", ".");
  if (!text) return null;
  return /^-?\d{1,3}(\.\d+)?$/.test(text) ? Number(text) : Number.NaN;
}

type FieldReader = (name: string) => string;

/**
 * The venue editor's fields as the API's full draft body (PUT replaces everything). Photos are not
 * edited here: the caller passes the venue's current ones through so a save never drops them.
 */
export function readVenueDraft(
  read: FieldReader,
  photos: string[],
  now: Date,
): { request: VenueDraft | null; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  const name = read("name").trim();
  if (!name) errors.name = "Nhập tên sân.";
  else if (name.length > NAME_MAX) errors.name = `Tên sân dài tối đa ${NAME_MAX} ký tự.`;
  const address = read("address").trim();
  if (address.length > TEXT_MAX) errors.address = `Địa chỉ dài tối đa ${TEXT_MAX} ký tự.`;
  const area = read("area").trim();
  if (area.length > NAME_MAX) errors.area = `Khu vực dài tối đa ${NAME_MAX} ký tự.`;
  const timeZone = TIME_ZONES.some((zone) => zone.value === read("timeZone")) ? read("timeZone") : "Asia/Ho_Chi_Minh";

  const latitude = coordinate(read("latitude"));
  const longitude = coordinate(read("longitude"));
  if (Number.isNaN(latitude) || (latitude !== null && Math.abs(latitude) > 90))
    errors.latitude = "Vĩ độ là một số từ -90 đến 90, ví dụ 10,7626.";
  if (Number.isNaN(longitude) || (longitude !== null && Math.abs(longitude) > 180))
    errors.longitude = "Kinh độ là một số từ -180 đến 180, ví dụ 106,6667.";
  if (!errors.latitude && !errors.longitude && (latitude === null) !== (longitude === null)) {
    errors[latitude === null ? "latitude" : "longitude"] = "Nhập cả vĩ độ và kinh độ, hoặc để trống cả hai.";
  }

  let price: VenueDraft["price"] = null;
  const amountText = read("priceAmount").trim();
  if (amountText) {
    const amount = parseAmount(amountText);
    if (amount === null) errors.priceAmount = "Nhập giá bằng số đồng, ví dụ 120000.";
    else {
      const unit = PRICE_UNITS.some((option) => option.value === read("priceUnit")) ? read("priceUnit") : "HOUR";
      const sourceKind = PRICE_SOURCES.some((option) => option.value === read("priceSource")) ? read("priceSource") : "VENUE";
      price = { amountMinor: amount, currency: "VND", unit, sourceKind, updatedAt: now.toISOString() };
    }
  }

  if (Object.keys(errors).length > 0) return { request: null, errors };
  return {
    request: {
      name,
      address,
      area,
      timeZone,
      latitude,
      longitude,
      openingHours: lines(read("openingHours")),
      courts: lines(read("courts")),
      amenities: lines(read("amenities")),
      photos,
      price,
    },
    errors,
  };
}

/** What a saved venue still lacks before the API will publish it, in the order the form asks for it. */
export function missingForPublish(
  venue: Pick<Venue, "address" | "area" | "latitude" | "longitude" | "timeZone" | "openingHours">,
): string[] {
  const missing: string[] = [];
  if (!venue.address.trim()) missing.push("địa chỉ");
  if (!venue.area.trim()) missing.push("khu vực");
  if (venue.latitude === null || venue.longitude === null) missing.push("tọa độ (vĩ độ và kinh độ)");
  if (!venue.timeZone) missing.push("múi giờ");
  if (venue.openingHours.length === 0) missing.push("giờ mở cửa");
  return missing;
}

/** "Cần thêm trước khi đăng: địa chỉ, tọa độ (vĩ độ và kinh độ)." */
export function publishProblem(missing: string[]): string | null {
  return missing.length === 0 ? null : `Cần thêm trước khi đăng: ${missing.join(", ")}. Lưu các ô đó rồi đăng lại.`;
}
