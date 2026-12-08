import { Check, MapPin, UsersRound } from "lucide-react";
import Link from "next/link";
import { formatMatchDay, formatTimeRange } from "@/lib/format/datetime";
import { feeText, levelRange, openSlots, reasonLabels, type Match } from "@/lib/matches/labels";
import { LevelRuler } from "@/components/players/level-insignia";
import { labelOf, FORMATS } from "@/lib/players/labels";
import { cn } from "@/lib/utils";
import { MatchStatusBadge } from "./match-status";

/**
 * Open slots in shuttle yellow (The One Cork Rule: "still open"); a full match says so in words.
 * Shared by the list, the recommendations and later the Host's own matches.
 */
/**
 * One seat per place, filled for those taken (Drawn Fact Rule): the count beside it says the same.
 * Past 12 places the seats would outgrow the badge, so the words stand alone.
 */
function Seats({ taken, capacity }: { taken: number; capacity: number }) {
  if (capacity > 12) return null;
  return (
    <span aria-hidden="true" data-testid="seats" className="inline-flex gap-0.5">
      {Array.from({ length: capacity }, (_, i) => (
        <i
          key={i}
          data-taken={i < taken || undefined}
          className={cn("block h-2.5 w-1.5", i < taken ? "bg-shuttle-ink" : "border border-shuttle-ink")}
        />
      ))}
    </span>
  );
}

export function SlotBadge({ match }: { match: Pick<Match, "capacity" | "occupied" | "status"> }) {
  const open = openSlots(match);
  if (match.status === "OPEN" && open > 0) {
    return (
      <span className="inline-flex items-center gap-1.5 bg-shuttle px-1.5 py-0.5 text-sm font-semibold whitespace-nowrap text-shuttle-ink">
        Còn {open}/{match.capacity} chỗ
        <Seats taken={match.capacity - open} capacity={match.capacity} />
      </span>
    );
  }
  return <MatchStatusBadge status={match.status === "OPEN" ? "FULL" : match.status} />;
}

/*
 * A match in a list, laid on the floor like a sticker (white, square, no shadow). Facts first, in
 * the order a player decides: when, where, what level, whether there is room, what it costs. The
 * whole tile opens the match; the title is the link's name. Times are the venue's (Global Constraints).
 */
export function MatchCard({
  match,
  now,
  reasons,
  featured = false,
  showDay = false,
  as: Heading = "h3",
}: {
  match: Match;
  /** The server's "now", so "Hôm nay" matches between server and browser. */
  now: Date;
  /** Recommendation reasons (API codes), shown as plain-word chips. */
  reasons?: readonly string[];
  featured?: boolean;
  /** Lists grouped by day leave the day out of each tile; recommendations show it. */
  showDay?: boolean;
  /** The title's heading level under its section. */
  as?: "h3" | "h4";
}) {
  const labels = reasons ? reasonLabels(reasons) : [];
  // The featured tile explains itself in full; the others keep their first two reasons (API order) so
  // three tiles do not repeat the same five ticks.
  const shown = featured ? labels : labels.slice(0, 2);
  const more = labels.length - shown.length;
  return (
    <article
      className={cn(
        // w-full: a flex child would otherwise shrink to its content and leave ragged tiles.
        // has-[a:focus-visible]: the focus ring outlines the whole tile, which is the real target.
        "relative flex w-full min-w-0 flex-col bg-card text-card-foreground transition-colors has-[a:focus-visible]:outline-3 has-[a:focus-visible]:outline-offset-2 has-[a:focus-visible]:outline-ink",
        featured ? "p-4 outline-3 -outline-offset-3 outline-shuttle sm:p-5" : "border border-border p-3.5 hover:border-ink-muted sm:p-4",
      )}
    >
      <p className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
        <span
          className={cn("font-display leading-none font-bold whitespace-nowrap tabular-nums", featured ? "text-[2rem]" : "text-[1.625rem]")}
        >
          {formatTimeRange(match.startAt, match.endAt, match.venue.timeZone)}
        </span>
        {showDay && (
          <span className="text-sm font-semibold text-ink-muted">{formatMatchDay(match.startAt, match.venue.timeZone, now)}</span>
        )}
        {/* The outline alone would not reach a screen reader; the API ranks this match first. */}
        {featured && <span className="text-sm font-semibold text-court">Hợp nhất với bạn</span>}
      </p>
      <Heading className="mt-2 text-[0.9375rem] leading-snug font-semibold [overflow-wrap:anywhere] text-ink">
        {/* The link covers the tile (after:inset-0) so the whole sticker is one target. */}
        <Link
          href={`/matches/${match.id}`}
          className="line-clamp-2 outline-none after:absolute after:inset-0 after:content-[''] hover:underline hover:underline-offset-4"
        >
          {match.title}
        </Link>
      </Heading>
      <p className="mt-1.5 flex min-w-0 items-center gap-1.5 text-sm">
        <MapPin className="size-4 shrink-0 text-court" aria-hidden="true" />
        {/* Area first: when a long venue name is cut, the district (a deciding fact) survives. */}
        <span className="truncate">
          <span className="font-semibold">{match.venue.area}</span> <span className="text-ink-muted">· {match.venue.name}</span>
        </span>
      </p>
      {/* The level wraps rather than truncates: it is a deciding fact, and the ruler after it flows with the words. */}
      <p className="mt-1 flex min-w-0 items-start gap-1.5 text-sm">
        <UsersRound className="mt-0.5 size-4 shrink-0 text-court" aria-hidden="true" />
        <span className="min-w-0">
          {labelOf(FORMATS, match.format)} · {levelRange(match.minLevel, match.maxLevel)}
          <LevelRuler min={match.minLevel} max={match.maxLevel} className="relative -top-px ml-2" />
        </span>
      </p>
      {shown.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Lý do gợi ý">
          {shown.map((label) => (
            <li key={label} className="inline-flex items-center gap-1 bg-floor px-2 py-1 text-sm font-medium text-court">
              <Check className="size-3.5 shrink-0" strokeWidth={3} aria-hidden="true" />
              {label}
            </li>
          ))}
          {more > 0 && <li className="inline-flex items-center px-1 py-1 text-sm text-ink-muted">+{more} lý do khác</li>}
        </ul>
      )}
      <p className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-3 text-sm">
        <SlotBadge match={match} />
        <span className="font-semibold whitespace-nowrap">{feeText(match)}</span>
      </p>
    </article>
  );
}
