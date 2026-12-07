import { CircleCheck, CircleHelp, CircleSlash, CircleX, Clock, FilePen, Wallet, type LucideIcon } from "lucide-react";
import { MatchStatusBadge } from "@/components/matches/match-status";
import type { ActivityItem } from "@/lib/participations/data";
import { PARTICIPATION_STATUS, type ParticipationStatus } from "@/lib/participations/join-state";
import { cn } from "@/lib/utils";

const TONE: Record<ParticipationStatus, { icon: LucideIcon; tone: string }> = {
  REQUESTED: { icon: Clock, tone: "text-ink" },
  AWAITING_PAYMENT: { icon: Wallet, tone: "text-ink" },
  JOINED: { icon: CircleCheck, tone: "text-court" },
  CHECKED_IN: { icon: CircleCheck, tone: "text-court" },
  COMPLETED: { icon: CircleCheck, tone: "text-ink-muted" },
  NO_SHOW: { icon: CircleHelp, tone: "text-ink-muted" },
  UNKNOWN: { icon: CircleHelp, tone: "text-ink-muted" },
  REJECTED: { icon: CircleSlash, tone: "text-destructive" },
  REMOVED: { icon: CircleSlash, tone: "text-destructive" },
  CANCELLED: { icon: CircleSlash, tone: "text-ink-muted" },
  EXPIRED: { icon: CircleSlash, tone: "text-ink-muted" },
};

/**
 * Where the player stands in a listed match: the Host sees the match's own state, a player their
 * place in it. A cancelled match says so first, whatever the place was. Icon plus word, never colour alone.
 */
export function ActivityStatus({ item, className }: { item: ActivityItem; className?: string }) {
  if (item.matchStatus === "DRAFT") {
    // Only the Host ever sees a draft; it is theirs to publish (F7).
    return (
      <span className={cn("inline-flex items-center gap-1.5 text-sm font-semibold text-ink", className)}>
        <FilePen className="size-4 shrink-0" aria-hidden="true" />
        Nháp
      </span>
    );
  }
  if (item.role === "HOST" || !item.participationStatus) return <MatchStatusBadge status={item.matchStatus} className={className} />;
  if (item.matchStatus === "CANCELLED") {
    return (
      <span className={cn("inline-flex items-center gap-1.5 text-sm font-semibold text-destructive", className)}>
        <CircleX className="size-4 shrink-0" aria-hidden="true" />
        Kèo đã hủy
      </span>
    );
  }
  const { icon: Icon, tone } = TONE[item.participationStatus];
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-sm font-semibold", tone, className)}>
      <Icon className="size-4 shrink-0" aria-hidden="true" />
      {PARTICIPATION_STATUS[item.participationStatus]}
    </span>
  );
}
