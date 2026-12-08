import { CalendarCheck, CalendarClock, CircleDashed, UserRound, type LucideIcon } from "lucide-react";
import { presetOf } from "@/lib/players/avatars";
import { initials, labelOf, RELIABILITY, SKILL_LEVELS, type Reliability, type SkillLevel } from "@/lib/players/labels";
import { cn } from "@/lib/utils";
import { AvatarArt } from "./avatar-art";
import { LevelInsignia } from "./level-insignia";

/*
 * The public face of a player (D-09: display name, level, reliability label, match count, nothing
 * private). Reused wherever a player appears: match detail (F5), the Host's roster (F7), reviews (F9).
 * Level is always self-assessed in V1 (D-22); a new player reads "Người mới", never a bad mark.
 * Each fact is also drawn (spec "Sân đang chơi", Drawn Fact Rule): the level as court lines, the
 * reliability label by its outline, the match count on a referee's flip board. The drawings are
 * aria-hidden and add no text, so the words read exactly as before.
 */

export type PlayerSummaryData = {
  displayName: string;
  skillLevel: SkillLevel;
  reliability: Reliability;
  /** 0–100 over the last participations; absent where the API does not expose it (own profile). */
  reliabilityScore?: number | null;
  reliabilitySampleSize?: number;
  matchCount: number;
  /** A drawn avatar's code (D-27), or null for the initials. */
  avatar?: string | null;
  /** Owner only: NEW draws the level's added lines dashed, still waiting on post-match feedback. */
  skillConfidence?: "NEW" | "DEVELOPING" | "ESTABLISHED";
};

const RELIABILITY_ICON: Record<Reliability, LucideIcon> = {
  NEW: CircleDashed,
  RELIABLE: CalendarCheck,
  GOOD: CalendarCheck,
  NEEDS_IMPROVEMENT: CalendarClock,
};

/**
 * A drawn avatar when the player picked one (D-27), otherwise initials on a court-green square. Before
 * the player has a name, a plain person icon. Decorative; the name is always beside it.
 */
export function PlayerAvatar({
  name,
  avatar,
  size = "md",
  className,
}: {
  name: string | null | undefined;
  avatar?: string | null;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const box = cn(size === "sm" && "size-9", size === "md" && "size-14", size === "lg" && "size-14 sm:size-20");
  const preset = presetOf(avatar);
  if (preset) return <AvatarArt preset={preset} className={cn("block shrink-0", box, className)} />;
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex shrink-0 items-center justify-center bg-court font-display font-bold text-court-ink select-none",
        box,
        size === "sm" && "text-lg",
        size === "md" && "text-2xl",
        size === "lg" && "text-2xl sm:text-[2.25rem]",
        "leading-none",
        className,
      )}
    >
      {name?.trim() ? initials(name) : <UserRound className="size-[55%]" strokeWidth={2.25} />}
    </span>
  );
}

/*
 * The four labels differ by outline as well as icon, never by colour alone: solid, bold outline, thin
 * outline, dashed (a court still being marked out: not enough data yet, not a bad mark). Green only
 * for a good record, so "Cần cải thiện" never shares the positive labels' colour.
 */
const RELIABILITY_SHAPE: Record<Reliability, string> = {
  RELIABLE: "border-2 border-court bg-court text-court-ink",
  GOOD: "border-2 border-court bg-card text-court",
  NEEDS_IMPROVEMENT: "border border-ink bg-card px-[0.6875rem] py-[0.3125rem] text-ink",
  NEW: "border-2 border-dashed border-ink-muted bg-card text-ink-muted",
};

/**
 * "Đúng hẹn n/N": one cell per participation the score counts, filled for the share it reports. A new
 * player gets the three dashed cells still to play. Nothing is drawn where the API sends no score.
 */
function ReliabilityStrip({ player }: { player: PlayerSummaryData }) {
  const { reliability, reliabilityScore, reliabilitySampleSize } = player;
  let cells: ("on" | "off" | "dash")[] = [];
  if (reliability === "NEW") cells = ["dash", "dash", "dash"];
  else if (reliabilityScore != null && reliabilitySampleSize) {
    const total = Math.min(reliabilitySampleSize, 20);
    const on = Math.round((reliabilityScore / 100) * total);
    cells = Array.from({ length: total }, (_, i) => (i < on ? "on" : "off"));
  }
  if (cells.length === 0) return null;
  return (
    <span aria-hidden="true" data-testid="reliability-strip" className="mt-2.5 flex gap-0.5">
      {cells.map((cell, i) => (
        <i
          key={i}
          className={cn(
            "block h-2.5 min-w-0 flex-1",
            cell === "on" && "max-w-3 bg-court",
            cell === "off" && "max-w-3 border border-input bg-card",
            cell === "dash" && "max-w-[1.375rem] border-[1.5px] border-dashed border-ink-muted bg-card",
          )}
        />
      ))}
    </span>
  );
}

/**
 * The match count on a referee's flip board, one tile per digit with the fold line across. The digits
 * are drawn by CSS from data attributes so the board adds no text: the number itself is read once,
 * from the screen-reader text beside it.
 */
export function ScoreBoard({ value, size = "md" }: { value: number; size?: "sm" | "md" }) {
  return (
    <span aria-hidden="true" data-testid="score-board" className="inline-flex shrink-0 items-stretch gap-[3px] bg-court-deep p-1">
      {[...String(Math.max(0, Math.trunc(value)))].map((digit, i) => (
        <b
          key={i}
          data-digit={digit}
          className={cn(
            "relative grid place-items-center bg-court px-1 font-display leading-none font-bold text-court-ink tabular-nums",
            "before:content-[attr(data-digit)] after:absolute after:inset-x-0 after:top-1/2 after:h-px after:bg-court-deep",
            size === "md" ? "h-9 min-w-[1.625rem] text-[1.75rem]" : "h-7 min-w-5 text-[1.375rem]",
          )}
        />
      ))}
    </span>
  );
}

function reliabilityDetail(player: PlayerSummaryData): string {
  const { reliability, reliabilityScore, reliabilitySampleSize } = player;
  if (reliability === "NEW" || reliabilityScore == null || !reliabilitySampleSize) return RELIABILITY[reliability].description;
  return `Có mặt đúng hẹn ${Math.round(reliabilityScore)}% trong ${reliabilitySampleSize} kèo gần nhất.`;
}

/** The court band behind a profile's name: the lines frame it, the avatar sits on it like a sticker. */
function ProfileBand({ player, Heading }: { player: PlayerSummaryData; Heading: "h1" | "h2" | "h3" }) {
  return (
    <div className="relative overflow-hidden bg-court p-4 text-court-ink sm:p-6">
      {/* A service line across the top and the doubles and singles sidelines at the right, at fixed
          distances from the edge so a long name never runs under them. */}
      <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-3.5 h-0.5 bg-line" />
      <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-4 w-0.5 bg-line" />
      <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-8 w-0.5 bg-line" />
      <div className="relative flex items-center gap-4 pr-10 sm:gap-5">
        <span className="inline-block shrink-0 border-[3px] border-line bg-line">
          <PlayerAvatar name={player.displayName} avatar={player.avatar} size="lg" />
        </span>
        <Heading
          className={cn(
            "min-w-0 font-display font-bold text-balance [overflow-wrap:anywhere] text-court-ink",
            "text-[1.875rem] sm:text-[2.5rem]",
            // After the size: tailwind-merge drops a line-height that comes before a font size.
            "leading-[1.05]",
          )}
        >
          {player.displayName}
        </Heading>
      </div>
    </div>
  );
}

export function PlayerSummary({
  player,
  as: Heading = "h2",
  own = false,
  className,
}: {
  player: PlayerSummaryData;
  as?: "h1" | "h2" | "h3";
  /** The viewer's own profile: an empty count invites the first match instead of reading as a lack. */
  own?: boolean;
  className?: string;
}) {
  const Icon = RELIABILITY_ICON[player.reliability];
  const page = Heading === "h1";
  return (
    <div className={cn("border border-border bg-card", page && "border-court", className)}>
      {page ? (
        <ProfileBand player={player} Heading={Heading} />
      ) : (
        <div className="flex items-center gap-4 p-4 sm:p-5">
          <PlayerAvatar name={player.displayName} avatar={player.avatar} size="md" />
          <Heading className="min-w-0 font-display text-[1.75rem] leading-[1.05] font-bold text-balance [overflow-wrap:anywhere] text-ink">
            {player.displayName}
          </Heading>
        </div>
      )}
      <dl className={cn("grid sm:grid-cols-[minmax(0,1.1fr)_minmax(0,1.5fr)_minmax(0,0.8fr)]", !page && "border-t border-border")}>
        <div className="border-b border-border p-4 sm:border-r sm:border-b-0 sm:p-5">
          <dt className="text-sm font-medium text-ink-muted">Trình độ</dt>
          <dd className="mt-2 flex items-center gap-3">
            <LevelInsignia level={player.skillLevel} tentative={player.skillConfidence === "NEW"} size={page ? 52 : 44} />
            <span className="min-w-0">
              <span className="block font-display text-[1.5rem] leading-none font-bold text-ink">
                {labelOf(SKILL_LEVELS, player.skillLevel)}
              </span>
              <span className="mt-1 block text-sm text-ink-muted">Tự đánh giá</span>
            </span>
          </dd>
        </div>
        <div className="border-b border-border p-4 sm:border-r sm:border-b-0 sm:p-5">
          <dt className="text-sm font-medium text-ink-muted">Độ tin cậy</dt>
          <dd className="mt-2">
            <span
              className={cn(
                "inline-flex items-center gap-1.5 py-1 pr-2.5 pl-2 text-sm leading-tight font-semibold",
                RELIABILITY_SHAPE[player.reliability],
              )}
            >
              <Icon className="size-4 shrink-0" aria-hidden="true" />
              {RELIABILITY[player.reliability].label}
            </span>
            <ReliabilityStrip player={player} />
            <span className="mt-2 block text-sm leading-snug text-ink-muted">{reliabilityDetail(player)}</span>
          </dd>
        </div>
        <div className="p-4 sm:p-5">
          <dt className="text-sm font-medium text-ink-muted">Đã chơi</dt>
          <dd className="mt-2 text-ink">
            <span className="flex items-center gap-2.5">
              <ScoreBoard value={player.matchCount} size={page ? "md" : "sm"} />
              <span>
                <span className="sr-only">{player.matchCount} </span>kèo
              </span>
            </span>
            {own && player.matchCount === 0 && (
              <span className="mt-2 block text-sm leading-snug text-ink-muted">Kèo đầu tiên của bạn sẽ được đếm ở đây.</span>
            )}
          </dd>
        </div>
      </dl>
    </div>
  );
}
