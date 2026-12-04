import { CircleCheck, CircleDot, CircleX, Play, UsersRound, type LucideIcon } from "lucide-react";
import { MATCH_STATUS, type MatchStatus } from "@/lib/matches/labels";
import { cn } from "@/lib/utils";

const STATUS: Record<Exclude<MatchStatus, "DRAFT">, { icon: LucideIcon; tone: string }> = {
  OPEN: { icon: CircleDot, tone: "text-court" },
  FULL: { icon: UsersRound, tone: "text-ink" },
  IN_PROGRESS: { icon: Play, tone: "text-court" },
  COMPLETED: { icon: CircleCheck, tone: "text-ink-muted" },
  CANCELLED: { icon: CircleX, tone: "text-destructive" },
};

/** A match's state as an icon beside a word, never colour alone (DESIGN.md, Status lines). */
export function MatchStatusBadge({ status, className }: { status: MatchStatus; className?: string }) {
  if (status === "DRAFT") return null;
  const { icon: Icon, tone } = STATUS[status];
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-sm font-semibold", tone, className)}>
      <Icon className="size-4 shrink-0" aria-hidden="true" />
      {MATCH_STATUS[status]}
    </span>
  );
}
