import type { components } from "@/lib/api/schema";
import type { Match } from "@/lib/matches/labels";

export type Participation = components["schemas"]["Participation"];
export type ParticipationStatus = components["schemas"]["ParticipationStatus"];

/** A participation's state in the player's words: the activity list and the join panel say the same thing. */
export const PARTICIPATION_STATUS: Record<ParticipationStatus, string> = {
  REQUESTED: "Chờ Host duyệt",
  AWAITING_PAYMENT: "Đang giữ chỗ",
  JOINED: "Đã tham gia",
  CHECKED_IN: "Đã điểm danh",
  COMPLETED: "Đã chơi",
  NO_SHOW: "Vắng mặt",
  UNKNOWN: "Chưa ghi nhận có mặt",
  REJECTED: "Host đã từ chối",
  REMOVED: "Host đã mời ra",
  CANCELLED: "Đã hủy tham gia",
  EXPIRED: "Đã hết hạn",
};

/** Who is looking at the match, as far as joining is concerned. */
export type Viewer = { kind: "guest" } | { kind: "incomplete" } | { kind: "player"; accountId: string; level: number };

/**
 * What the join panel shows, derived only from the server's state (plan F6): never "joined" before
 * the API said so. Participation comes first (a joined player on a full match is still joined),
 * then the match, then the viewer.
 */
export type JoinState =
  | { kind: "host" }
  | { kind: "joined"; participation: Participation; cancellable: boolean }
  | { kind: "requested"; participation: Participation; cancellable: boolean }
  | { kind: "declined"; status: "REJECTED" | "REMOVED"; reason: string }
  | { kind: "played"; status: ParticipationStatus }
  | { kind: "cancelled_match"; reason: string | null }
  | { kind: "closed" }
  | { kind: "full" }
  | { kind: "guest" }
  | { kind: "incomplete" }
  | { kind: "level" }
  | { kind: "open"; needsApproval: boolean; previous: "CANCELLED" | "EXPIRED" | null };

export function joinState(match: Match, participation: Participation | null, viewer: Viewer, now: Date): JoinState {
  if (viewer.kind === "player" && viewer.accountId === match.hostId) return { kind: "host" };
  const started = new Date(match.startAt).getTime() <= now.getTime();
  const live = !started && (match.status === "OPEN" || match.status === "FULL");

  switch (participation?.status) {
    case "JOINED":
    case "CHECKED_IN":
      return { kind: "joined", participation, cancellable: live && participation.status === "JOINED" };
    case "REQUESTED":
    // Only an old match with a deposit gives this; the web makes none (D-33) and the API drops it next.
    case "AWAITING_PAYMENT":
      return { kind: "requested", participation, cancellable: live };
    case "REJECTED":
    case "REMOVED":
      return { kind: "declined", status: participation.status, reason: participation.decisionReason.trim() };
    case "COMPLETED":
    case "NO_SHOW":
    case "UNKNOWN":
      return { kind: "played", status: participation.status };
  }

  if (match.status === "CANCELLED") {
    // Cancelling the match ends the places in it at the same moment; anyone who left earlier has their own reason there.
    const ended = participation?.status === "CANCELLED" && participation.updatedAt === match.updatedAt;
    return { kind: "cancelled_match", reason: (ended && participation.decisionReason.trim()) || null };
  }
  if (!live) return { kind: "closed" };
  if (match.status === "FULL") return { kind: "full" };
  if (viewer.kind === "guest") return { kind: "guest" };
  if (viewer.kind === "incomplete") return { kind: "incomplete" };
  const needsApproval = match.joinMode === "APPROVAL_REQUIRED";
  // An instant match takes only players inside its level range; the Host can approve anyone (backend Join).
  if (!needsApproval && (viewer.level < match.minLevel || viewer.level > match.maxLevel)) return { kind: "level" };
  const previous = participation?.status === "CANCELLED" || participation?.status === "EXPIRED" ? participation.status : null;
  return { kind: "open", needsApproval, previous };
}

/** The join panel's id: the phone strip on the match page links to it. Kept here, not in the client component, so the server page reads a plain string. */
export const JOIN_PANEL_ID = "tham-gia";

/** D-15 and the trust signal: leaving a joined match less than this long before it starts is a late cancellation. */
export const LATE_CANCEL_HOURS = 6;

export function isLateCancel(startAt: string, now: Date): boolean {
  return new Date(startAt).getTime() - now.getTime() < LATE_CANCEL_HOURS * 3_600_000;
}

/** The preset reasons in the cancel panel; "other" asks for the player's own words. */
export const CANCEL_REASONS = ["Bận việc đột xuất", "Không khỏe hoặc chấn thương", "Trùng lịch khác"] as const;
export const OTHER_REASON = "other";
export const REASON_MAX = 500;

/** The reason to send, or a problem to show beside the choice. */
export function cancelReason(choice: string, text: string): { reason: string | null; problem: string | null } {
  if ((CANCEL_REASONS as readonly string[]).includes(choice)) return { reason: choice, problem: null };
  if (choice !== OTHER_REASON) return { reason: null, problem: "Chọn một lý do." };
  const reason = text.trim();
  if (!reason) return { reason: null, problem: "Nhập lý do hủy." };
  if (reason.length > REASON_MAX) return { reason: null, problem: `Lý do tối đa ${REASON_MAX} ký tự.` };
  return { reason, problem: null };
}
