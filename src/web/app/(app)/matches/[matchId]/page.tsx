import { ArrowLeft, CircleX, ShieldAlert } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { TextLink } from "@/components/form/text-link";
import { MatchFacts } from "@/components/matches/match-facts";
import { MatchStatusBadge } from "@/components/matches/match-status";
import { PlayerSummary } from "@/components/players/player-summary";
import { formatMatchDay, formatTimeRange } from "@/lib/format/datetime";
import { getMatch } from "@/lib/matches/data";
import { matchesHref } from "@/lib/matches/filters";
import type { MatchStatus } from "@/lib/matches/labels";
import { cn } from "@/lib/utils";
import { getPublicPlayer } from "@/lib/players/current";

type Params = Promise<{ matchId: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const match = await getMatch((await params).matchId);
  return {
    title: match ? `${match.title} · Badminton Hub` : "Không tìm thấy kèo · Badminton Hub",
  };
}

/** What a status means for someone reading the page now; an open match needs no note. */
const STATUS_NOTE: Partial<Record<MatchStatus, string>> = {
  FULL: "Kèo đã đủ người. Nếu có người rút, chỗ trống sẽ mở lại.",
  IN_PROGRESS: "Kèo đang diễn ra.",
  COMPLETED: "Kèo đã kết thúc.",
  CANCELLED: "Kèo này đã bị hủy, không còn diễn ra.",
};

/*
 * Match detail (plan F5): everything needed to decide, in the order it is weighed. Every status but
 * DRAFT opens, so a link shared before a cancellation still explains what happened. The court
 * booking is the Host's own word (courtAttestation.bookingGuaranteed is always false), and the page
 * says so, right under the facts it qualifies. F6 adds joining below the facts.
 */
export default async function MatchPage({ params }: { params: Params }) {
  const match = await getMatch((await params).matchId);
  if (!match) notFound();
  const host = await getPublicPlayer(match.hostId);
  const note = STATUS_NOTE[match.status];
  const now = new Date();
  const cancelled = match.status === "CANCELLED";

  return (
    <div className="space-y-8">
      <Link
        href="/matches"
        className="inline-flex min-h-11 items-center gap-1.5 text-[0.9375rem] font-semibold text-court underline-offset-4 hover:text-court-deep hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Tất cả kèo
      </Link>

      <header className="max-w-[48rem] space-y-3">
        <h1 className="font-display text-[2.25rem] leading-[1.05] font-bold text-balance [overflow-wrap:anywhere] text-ink sm:text-[2.75rem]">
          {match.title}
        </h1>
        <p className="flex flex-wrap items-baseline gap-x-3 gap-y-2">
          <span className={cn("font-display text-[1.75rem] leading-none font-bold tabular-nums", cancelled && "text-ink-muted")}>
            {formatTimeRange(match.startAt, match.endAt, match.venue.timeZone)}
          </span>
          <span className="text-[0.9375rem] font-semibold text-ink-muted">{formatMatchDay(match.startAt, match.venue.timeZone, now)}</span>
          <MatchStatusBadge status={match.status} />
        </p>
      </header>

      {note && (
        <p
          className={cn(
            "flex max-w-[48rem] gap-2.5 border-2 bg-card p-4 text-[0.9375rem] leading-relaxed",
            cancelled ? "border-destructive" : "border-border",
          )}
        >
          {cancelled && <CircleX className="mt-0.5 size-5 shrink-0 text-destructive" aria-hidden="true" />}
          <span>{note}</span>
        </p>
      )}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-start">
        <div className="min-w-0 space-y-8">
          <div className="space-y-2.5">
            <MatchFacts match={match} />
            <p className="flex gap-2.5 text-sm leading-relaxed text-ink">
              <ShieldAlert className="mt-0.5 size-4 shrink-0 text-ink-muted" aria-hidden="true" />
              <span>Host tự xác nhận đã có sân; Badminton Hub không bảo đảm việc đặt sân.</span>
            </p>
          </div>
          {match.description && (
            <section aria-labelledby="about-heading" className="space-y-2">
              <h2 id="about-heading" className="font-display text-[1.5rem] leading-none font-bold text-ink">
                Về kèo này
              </h2>
              <p className="max-w-[40rem] text-[0.9375rem] leading-relaxed whitespace-pre-line [overflow-wrap:anywhere] text-ink">
                {match.description}
              </p>
            </section>
          )}
          {match.rules && (
            <section aria-labelledby="rules-heading" className="space-y-2">
              <h2 id="rules-heading" className="font-display text-[1.5rem] leading-none font-bold text-ink">
                Luật của Host
              </h2>
              <p className="max-w-[40rem] text-[0.9375rem] leading-relaxed whitespace-pre-line [overflow-wrap:anywhere] text-ink">
                {match.rules}
              </p>
            </section>
          )}
        </div>

        <aside className="min-w-0 space-y-4" aria-labelledby="host-heading">
          <h2 id="host-heading" className="font-display text-[1.5rem] leading-none font-bold text-ink">
            Host
          </h2>
          {host ? (
            <>
              <PlayerSummary player={host} as="h3" />
              <TextLink href={`/players/${match.hostId}`}>Xem hồ sơ Host</TextLink>
            </>
          ) : (
            <p className="text-[0.9375rem] text-ink-muted">Host chưa có hồ sơ công khai.</p>
          )}
        </aside>
      </div>

      {match.venue.area && (
        <p>
          <TextLink href={matchesHref({}, { area: match.venue.area })}>Xem kèo khác ở {match.venue.area}</TextLink>
        </p>
      )}
    </div>
  );
}
