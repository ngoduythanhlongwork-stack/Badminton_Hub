import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageTitle } from "@/components/app/page-title";
import { DoneNotice } from "@/components/form/done-notice";
import { ReviewForm, Reviewed, type ReviewTarget } from "@/components/trust/review-form";
import { formatMatchDay, formatTimeRange } from "@/lib/format/datetime";
import { getMatch } from "@/lib/matches/data";
import { atTime } from "@/lib/payments/payments";
import { getMe, getPublicPlayer } from "@/lib/players/current";
import { labelOf, SKILL_LEVELS } from "@/lib/players/labels";
import { getReviewEligibility } from "@/lib/trust/data";
import { reviewsOpenAt } from "@/lib/trust/review";

export const metadata: Metadata = { title: "Đánh giá kèo · Badminton Hub" };

type Params = Promise<{ matchId: string }>;
type SearchParams = Promise<{ done?: string; count?: string; at?: string }>;

/*
 * "Đánh giá kèo" (plan F9). Only people the Host marked present review, and only each other, within
 * 7 days of the match being recorded as played (24 hours after its end). Every other case is said in
 * one sentence, in the API's terms (GET /matches/{id}/reviews/mine), never as a disabled form.
 */
export default async function ReviewMatchPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const { matchId } = await params;
  const [match, me, eligibility] = await Promise.all([getMatch(matchId), getMe(), getReviewEligibility(matchId)]);
  if (!match || !me || !eligibility) notFound();
  const query = await searchParams;
  const now = new Date();
  const zone = match.venue.timeZone;
  const isHost = me.account.id === match.hostId;
  // The level each player gave themselves: the review judges against it, so it is shown, not recalled.
  const [host, ...players] = await Promise.all(
    [match.hostId, ...eligibility.targets.map((target) => target.playerId)].map((id) => getPublicPlayer(id).catch(() => null)),
  );
  const targets: ReviewTarget[] = eligibility.targets.map((target, index) => ({
    playerId: target.playerId,
    name: players[index]?.displayName ?? "Người chơi",
    level: labelOf(SKILL_LEVELS, players[index]?.skillLevel),
    avatar: players[index]?.avatar,
    reviewed: target.reviewed,
  }));
  const sent = Number(query.count);
  const done = query.done === "sent" && Number.isSafeInteger(sent) && sent > 0 ? `Đã gửi đánh giá cho ${sent} người.` : null;
  const left = targets.filter((target) => !target.reviewed);

  return (
    <div className="max-w-[44rem] space-y-6">
      <header className="space-y-2">
        <Link
          href={`/matches/${match.id}`}
          className="inline-flex min-h-11 items-center gap-1.5 text-[0.9375rem] font-semibold text-court underline-offset-4 hover:text-court-deep hover:underline"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Trang kèo
        </Link>
        <PageTitle>Đánh giá kèo</PageTitle>
        <p className="text-[0.9375rem] leading-snug [overflow-wrap:anywhere] text-ink">
          <span className="font-semibold">{match.title}</span>
          <span className="text-ink-muted tabular-nums">
            {" "}
            · {formatTimeRange(match.startAt, match.endAt, zone)}, {lowerFirst(formatMatchDay(match.startAt, zone, now))}
          </span>
        </p>
      </header>

      {done && <DoneNotice key={`${query.done}-${query.at ?? ""}`}>{done}</DoneNotice>}

      {eligibility.reviewable ? (
        left.length > 0 ? (
          <ReviewForm
            matchId={match.id}
            hostName={host?.displayName ?? "Host"}
            targets={targets}
            closes={eligibility.closesAt ? atTime(eligibility.closesAt, zone, now) : "7 ngày sau khi kèo xong"}
          />
        ) : (
          <div className="space-y-4">
            <p className="text-[0.9375rem] leading-relaxed text-ink">
              {targets.length > 0 ? "Bạn đã đánh giá mọi người có mặt ở kèo." : "Không có ai khác được ghi có mặt ở kèo này để đánh giá."}
            </p>
            {targets.length > 0 && (
              <ul className="space-y-3">
                {targets.map((target) => (
                  <li key={target.playerId}>
                    <Reviewed target={target} />
                  </li>
                ))}
              </ul>
            )}
          </div>
        )
      ) : (
        <p className="border border-border bg-card p-4 text-[0.9375rem] leading-relaxed text-pretty text-ink">
          {closedNote(eligibility.reason, {
            isHost,
            cancelled: match.status === "CANCELLED",
            opensAt: atTime(reviewsOpenAt(match.endAt), zone, now),
          })}
        </p>
      )}
    </div>
  );
}

function lowerFirst(text: string): string {
  return `${text.charAt(0).toLowerCase()}${text.slice(1)}`;
}

/** Why there is nothing to review, in one sentence. */
function closedNote(
  reason: string | null | undefined,
  { isHost, cancelled, opensAt }: { isHost: boolean; cancelled: boolean; opensAt: string },
): string {
  if (cancelled) return "Kèo đã hủy nên không có đánh giá.";
  if (isHost && reason !== "NOT_COMPLETED") return "Đây là kèo bạn tổ chức: người chơi có mặt đánh giá nhau và đánh giá cách bạn tổ chức.";
  switch (reason) {
    case "NOT_COMPLETED":
      return `Đánh giá mở lúc ${opensAt}, 24 giờ sau khi kèo kết thúc, và mở trong 7 ngày.`;
    case "WINDOW_CLOSED":
      return "Đã quá 7 ngày sau khi kèo xong nên không gửi đánh giá được nữa.";
    default:
      return "Chỉ người có mặt ở kèo mới đánh giá được.";
  }
}
