import { ArrowDown, ArrowLeft, ArrowRight, CircleX, ClipboardCheck, MessagesSquare, ShieldAlert } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { TrackView } from "@/components/analytics/track-view";
import { TextLink } from "@/components/form/text-link";
import { MatchFacts } from "@/components/matches/match-facts";
import { JoinPanel, type PanelMoney } from "@/components/matches/join-panel";
import { formatMoney } from "@/lib/format/money";
import { buttonVariants } from "@/components/ui/button";
import { SlotBadge } from "@/components/matches/match-card";
import { MatchStatusBadge } from "@/components/matches/match-status";
import { PlayerSummary } from "@/components/players/player-summary";
import { ReportToggle } from "@/components/trust/report-toggle";
import { formatMatchDay, formatTimeRange } from "@/lib/format/datetime";
import { getMatch } from "@/lib/matches/data";
import { matchesHref } from "@/lib/matches/filters";
import { feeText, levelRank, type MatchStatus } from "@/lib/matches/labels";
import { getMyParticipation } from "@/lib/participations/data";
import type { Participation } from "@/lib/participations/join-state";
import { getLedger } from "@/lib/payments/data";
import { atTime, totals } from "@/lib/payments/payments";
import { getReviewEligibility } from "@/lib/trust/data";
import { isLateCancel, JOIN_PANEL_ID, joinState, type Viewer } from "@/lib/participations/join-state";
import { cn } from "@/lib/utils";
import { getMe, getOwnProfile, getPublicPlayer } from "@/lib/players/current";

type Params = Promise<{ matchId: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const match = await getMatch((await params).matchId);
  return {
    title: match ? `${match.title} · Badminton Hub` : "Không tìm thấy kèo · Badminton Hub",
  };
}

/** What a status means for someone reading the page now; an open or full match is explained by the join panel. */
const STATUS_NOTE: Partial<Record<MatchStatus, string>> = {
  IN_PROGRESS: "Kèo đang diễn ra.",
  COMPLETED: "Kèo đã kết thúc.",
  CANCELLED: "Kèo này đã bị hủy, không còn diễn ra.",
};

/*
 * Match detail (plan F5): everything needed to decide, in the order it is weighed. Every status but
 * DRAFT opens, so a link shared before a cancellation still explains what happened. The court
 * booking is the Host's own word (courtAttestation.bookingGuaranteed is always false), and the page
 * says so, right under the facts it qualifies. Joining (F6) sits after the Host, so the player has
 * seen who runs the match before committing; on a phone a strip under the title says there is room
 * and leads down to it.
 */
export default async function MatchPage({ params }: { params: Params }) {
  const match = await getMatch((await params).matchId);
  if (!match) notFound();
  const [host, participation, viewer] = await Promise.all([getPublicPlayer(match.hostId), getMyParticipation(match.id), currentViewer()]);
  const note = STATUS_NOTE[match.status];
  const now = new Date();
  const cancelled = match.status === "CANCELLED";
  const join = joinState(match, participation, viewer, now);
  const money =
    (join.kind === "joined" || join.kind === "awaiting_payment") && match.feeMinor > 0 ? await moneyOf(join.participation) : null;
  // On a phone the panel is far below: money still owed is said up top, with the way to pay (critique F8).
  const owes = join.kind === "awaiting_payment" || (join.kind === "joined" && money !== null && money.left > 0);
  // The status note already explains a cancelled or finished match; the panel adds nothing there.
  const showJoin = !(join.kind === "cancelled_match" || (join.kind === "closed" && note));
  const inRoom = participation !== null && IN_ROOM.has(participation.status);
  // Driven by what the API will accept, so the strip never offers a review that is closed or done (critique F8).
  const eligibility = participation?.status === "COMPLETED" ? await getReviewEligibility(match.id).catch(() => null) : null;
  const toReview = eligibility?.reviewable ? eligibility.targets.filter((target) => !target.reviewed).length : 0;
  const canReview = toReview > 0;
  const roomLine = canReview
    ? `Còn ${toReview} người bạn chưa đánh giá${eligibility?.closesAt ? `, đến ${atTime(eligibility.closesAt, match.venue.timeZone, now)}` : ""}.`
    : participation?.status === "NO_SHOW" || participation?.status === "UNKNOWN"
      ? "Bạn không được ghi có mặt ở kèo này."
      : participation?.status === "COMPLETED"
        ? "Kèo đã xong."
        : "Phòng chat: nói chuyện với Host và người cùng kèo.";

  return (
    <div className="space-y-8">
      {/* Funnel (F11): a signed-in player's look at the match; the Host's own looks would skew detail -> join. */}
      {viewer.kind !== "guest" && join.kind !== "host" && <TrackView key={match.id} eventType="MatchDetailViewed" matchId={match.id} />}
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

      {join.kind === "host" && (
        // The Host's own match: their work is on its management page, said first on every screen size (critique F5).
        <div className="flex max-w-[48rem] flex-col gap-3 border-2 border-ink bg-card px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="min-w-0 text-[0.9375rem] font-semibold text-ink">Bạn tổ chức kèo này.</p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Link
              href={`/matches/${match.id}/room`}
              className={cn(buttonVariants({ variant: "outline", size: "sm" }), "shrink-0 max-sm:w-full")}
            >
              <MessagesSquare aria-hidden="true" />
              Phòng chat
            </Link>
            <Link
              href={`/matches/${match.id}/manage`}
              className={cn(buttonVariants({ variant: "court", size: "sm" }), "shrink-0 max-sm:w-full")}
            >
              Quản lý kèo
              <ArrowRight aria-hidden="true" />
            </Link>
          </div>
        </div>
      )}

      {(inRoom || canReview) && (
        // The players in it talk in the room; once the match is recorded as played, those present review it (F9).
        <div className="flex max-w-[48rem] flex-col gap-3 border-2 border-ink bg-card px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="min-w-0 text-[0.9375rem] font-semibold text-ink">{roomLine}</p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Link
              href={`/matches/${match.id}/room`}
              className={cn(buttonVariants({ variant: "outline", size: "sm" }), "shrink-0 max-sm:w-full")}
            >
              <MessagesSquare aria-hidden="true" />
              Phòng chat
            </Link>
            {canReview && (
              <Link
                href={`/matches/${match.id}/review`}
                className={cn(buttonVariants({ variant: "court", size: "sm" }), "shrink-0 max-sm:w-full")}
              >
                <ClipboardCheck aria-hidden="true" />
                Đánh giá kèo
              </Link>
            )}
          </div>
        </div>
      )}

      {join.kind === "open" && (
        // On a phone the panel sits below the facts and the Host: say up here that there is room, and take them there (critique F1).
        <div className="flex items-center justify-between gap-4 border border-border bg-card px-4 py-3 lg:hidden">
          <p className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 font-semibold text-ink tabular-nums">
            <span className="whitespace-nowrap">{feeText(match)}</span>
            <SlotBadge match={match} />
          </p>
          <a
            href={`#${JOIN_PANEL_ID}`}
            aria-label={join.needsApproval ? "Đến phần xin tham gia" : "Đến phần tham gia"}
            className={cn(buttonVariants({ size: "sm" }), "shrink-0")}
          >
            {join.needsApproval ? "Xin tham gia" : "Tham gia"}
            <ArrowDown aria-hidden="true" />
          </a>
        </div>
      )}

      {owes && (join.kind === "joined" || join.kind === "awaiting_payment") && (
        <div className="flex items-center justify-between gap-4 border border-border bg-card px-4 py-3 lg:hidden">
          <p className="min-w-0 font-semibold text-ink tabular-nums">
            {join.kind === "awaiting_payment"
              ? join.participation.hold?.transferReportedAt
                ? "Đã báo chuyển cọc, chờ Host xác nhận"
                : "Đang giữ chỗ, chờ bạn chuyển cọc"
              : `Còn ${formatMoney(money!.left, match.currency)} cần chuyển`}
          </p>
          <Link
            href={`/participations/${join.participation.id}/payment?match=${match.id}`}
            className={cn(buttonVariants({ size: "sm" }), "shrink-0")}
          >
            Chuyển khoản
          </Link>
        </div>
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

        <div className="min-w-0 space-y-8">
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
          {showJoin && (
            <JoinPanel
              match={match}
              state={join}
              late={isLateCancel(match.startAt, now)}
              viewerLevel={viewer.kind === "player" ? viewer.level : null}
              money={money}
              now={now.toISOString()}
            />
          )}
        </div>
      </div>

      {match.venue.area && (
        <p>
          <TextLink href={matchesHref({}, { area: match.venue.area })}>Xem kèo khác ở {match.venue.area}</TextLink>
        </p>
      )}

      {viewer.kind !== "guest" && join.kind !== "host" && (
        <div className="max-w-[40rem] border-t border-border pt-4">
          <ReportToggle
            subjectType="MATCH"
            subjectId={match.id}
            targetActorId={match.hostId}
            heading="Báo cáo kèo này?"
            who="kèo này"
            quiet
          />
        </div>
      )}
    </div>
  );
}

/**
 * Who reaches the room from here: anyone whose place in the match is or was real. The room itself
 * decides how far back each one reads; someone who left reads up to when they left.
 */
const IN_ROOM = new Set<Participation["status"]>(["JOINED", "CHECKED_IN", "COMPLETED", "NO_SHOW", "UNKNOWN"]);

/** Who is looking, for joining: a guest, a player who has not finished the profile, or a player with a level. */
async function currentViewer(): Promise<Viewer> {
  const [me, profile] = await Promise.all([getMe(), getOwnProfile()]);
  if (!me) return { kind: "guest" };
  if (profile?.status !== "COMPLETE" || !profile.skillLevel) return { kind: "incomplete" };
  return { kind: "player", accountId: me.account.id, level: levelRank(profile.skillLevel) };
}

/** What a joined player still owes on a paid match; null until the API has written the amounts. */
async function moneyOf(participation: Participation): Promise<PanelMoney | null> {
  const ledger = await getLedger(participation.id);
  if (!ledger || ledger.obligations.length === 0) return null;
  const { received, left, reported, notFound } = totals(ledger);
  return { received, left, reported, notFound };
}
