import { CalendarCheck, CalendarClock, CircleDashed, UserRound, type LucideIcon } from "lucide-react";
import { initials, labelOf, RELIABILITY, SKILL_LEVELS, type Reliability, type SkillLevel } from "@/lib/players/labels";
import { cn } from "@/lib/utils";

/*
 * The public face of a player (D-09: display name, level, reliability label, match count, nothing
 * private). Reused wherever a player appears: match detail (F5), the Host's roster (F7), reviews (F9).
 * Level is always self-assessed in V1 (D-22); a new player reads "Người mới", never a bad mark.
 */

export type PlayerSummaryData = {
  displayName: string;
  skillLevel: SkillLevel;
  reliability: Reliability;
  /** 0–100 over the last participations; absent where the API does not expose it (own profile). */
  reliabilityScore?: number | null;
  reliabilitySampleSize?: number;
  matchCount: number;
};

const RELIABILITY_ICON: Record<Reliability, LucideIcon> = {
  NEW: CircleDashed,
  RELIABLE: CalendarCheck,
  GOOD: CalendarCheck,
  NEEDS_IMPROVEMENT: CalendarClock,
};

/**
 * Initials on a court-green square: no photo upload in the pilot (plan F4). Before the player has a
 * name, a plain person icon. Decorative; the name is always beside it.
 */
export function PlayerAvatar({
  name,
  size = "md",
  className,
}: {
  name: string | null | undefined;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex shrink-0 items-center justify-center bg-court font-display font-bold text-court-ink select-none",
        size === "sm" && "size-9 text-lg",
        size === "md" && "size-14 text-2xl",
        size === "lg" && "size-14 text-2xl sm:size-20 sm:text-[2.25rem]",
        "leading-none",
        className,
      )}
    >
      {name?.trim() ? initials(name) : <UserRound className="size-[55%]" strokeWidth={2.25} />}
    </span>
  );
}

/** Green only for a good record: "Cần cải thiện" must not share the colour of the positive labels. */
const RELIABILITY_TONE: Record<Reliability, string> = {
  NEW: "text-ink-muted",
  RELIABLE: "text-court",
  GOOD: "text-court",
  NEEDS_IMPROVEMENT: "text-ink",
};

function reliabilityDetail(player: PlayerSummaryData): string {
  const { reliability, reliabilityScore, reliabilitySampleSize } = player;
  if (reliability === "NEW" || reliabilityScore == null || !reliabilitySampleSize) return RELIABILITY[reliability].description;
  return `Có mặt đúng hẹn ${Math.round(reliabilityScore)}% trong ${reliabilitySampleSize} kèo gần nhất.`;
}

export function PlayerSummary({
  player,
  as: Heading = "h2",
  className,
}: {
  player: PlayerSummaryData;
  as?: "h1" | "h2" | "h3";
  className?: string;
}) {
  const Icon = RELIABILITY_ICON[player.reliability];
  return (
    <div className={cn("border border-border bg-card", className)}>
      <div className="flex items-center gap-4 p-4 sm:p-5">
        <PlayerAvatar name={player.displayName} size={Heading === "h1" ? "lg" : "md"} />
        <Heading
          className={cn(
            "min-w-0 font-display font-bold text-balance [overflow-wrap:anywhere] text-ink",
            Heading === "h1" ? "text-[1.875rem] sm:text-[2.5rem]" : "text-[1.75rem]",
            // After the size: tailwind-merge drops a line-height that comes before a font size.
            "leading-[1.05]",
          )}
        >
          {player.displayName}
        </Heading>
      </div>
      <dl className="grid border-t border-border sm:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)_minmax(0,0.8fr)]">
        <div className="border-b border-border p-4 sm:border-r sm:border-b-0 sm:p-5">
          <dt className="text-sm font-medium text-ink-muted">Trình độ</dt>
          <dd className="mt-1">
            <span className="font-display text-[1.5rem] leading-none font-bold text-ink">{labelOf(SKILL_LEVELS, player.skillLevel)}</span>
            <span className="mt-1 block text-sm text-ink-muted">Tự đánh giá</span>
          </dd>
        </div>
        <div className="border-b border-border p-4 sm:border-r sm:border-b-0 sm:p-5">
          <dt className="text-sm font-medium text-ink-muted">Độ tin cậy</dt>
          <dd className="mt-1">
            <span className="flex items-center gap-2 font-semibold text-ink">
              <Icon className={cn("size-5", RELIABILITY_TONE[player.reliability])} aria-hidden="true" />
              {RELIABILITY[player.reliability].label}
            </span>
            <span className="mt-1 block text-sm leading-snug text-ink-muted">{reliabilityDetail(player)}</span>
          </dd>
        </div>
        <div className="p-4 sm:p-5">
          <dt className="text-sm font-medium text-ink-muted">Đã chơi</dt>
          <dd className="mt-1 text-ink">
            <span className="font-display text-[1.5rem] leading-none font-bold tabular-nums">{player.matchCount}</span> kèo
          </dd>
        </div>
      </dl>
    </div>
  );
}
