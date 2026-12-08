import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DoneNotice } from "@/components/form/done-notice";
import { TextLink } from "@/components/form/text-link";
import { PlayerSummary } from "@/components/players/player-summary";
import { BlockControls } from "@/components/trust/block-controls";
import { ReportToggle } from "@/components/trust/report-toggle";
import { getPublicBadges, getPublicPlayer } from "@/lib/players/current";
import { BadgeSection } from "@/components/players/badges";
import { blocks } from "@/lib/trust/data";
import { isLiveSession } from "@/lib/session/options";
import { getSession } from "@/lib/session/session";

type Params = Promise<{ playerId: string }>;
type SearchParams = Promise<{ done?: string; at?: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const player = await getPublicPlayer((await params).playerId);
  return { title: player ? `${player.displayName} · Badminton Hub` : "Không tìm thấy người chơi · Badminton Hub" };
}

/**
 * Public player profile (D-09): only what a Host or another player needs to decide, nothing private.
 * Guests may view it. A signed-in visitor can also block or report the player (F9).
 */
export default async function PlayerPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const player = await getPublicPlayer((await params).playerId);
  if (!player) notFound();
  const session = await getSession();
  const signedIn = isLiveSession(session);
  const own = signedIn && session.accountId === player.accountId;
  // An unreadable block list only costs the "Bỏ chặn" state: blocking again is harmless.
  const [blocked, badges] = await Promise.all([
    signedIn && !own ? blocks(player.accountId).catch(() => false) : false,
    getPublicBadges(player.accountId),
  ]);
  const query = await searchParams;
  const name = player.displayName;
  const done =
    query.done === "blocked"
      ? `Đã chặn ${name}. Hai bạn không tham gia được kèo của nhau và kèo của ${name} không còn trong “Gợi ý cho bạn”.`
      : query.done === "unblocked"
        ? `Đã bỏ chặn ${name}.`
        : null;
  return (
    <div className="max-w-[48rem] space-y-6">
      {done && <DoneNotice key={`${query.done}-${query.at ?? ""}`}>{done}</DoneNotice>}
      <PlayerSummary player={player} as="h1" />
      <div className="max-w-[40rem] space-y-3 text-[0.9375rem] leading-relaxed text-pretty text-ink-muted">
        <p>Trình độ do người chơi tự đánh giá.</p>
        {/* The scoring rule is there for whoever wonders, not read by everyone first. */}
        <details className="group">
          <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-court underline underline-offset-4 hover:text-court-deep">
            Độ tin cậy tính thế nào?
          </summary>
          <p className="mt-1">
            Tính trên tối đa 20 kèo gần nhất: có mặt được trọn điểm, hủy trong vòng 6 giờ trước giờ chơi được nửa điểm, vắng mặt được 0
            điểm. Kèo do Host hủy không tính. Cần ít nhất 3 kèo mới có nhãn.
          </p>
        </details>
      </div>
      <BadgeSection own={false} badges={badges} />
      {own && (
        <p className="text-[0.9375rem] text-ink-muted">
          Đây là cách người khác thấy hồ sơ của bạn. <TextLink href="/profile">Về trang hồ sơ</TextLink>
        </p>
      )}
      {signedIn && !own && (
        <section aria-labelledby="trouble-heading" className="max-w-[40rem] space-y-3 border-t border-border pt-6">
          <h2 id="trouble-heading" className="font-display text-[1.25rem] leading-none font-bold text-ink">
            Có chuyện không ổn?
          </h2>
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-start">
            <BlockControls accountId={player.accountId} name={name} blocked={blocked} />
            <ReportToggle subjectType="USER" subjectId={player.accountId} targetActorId={player.accountId} heading={`Báo cáo ${name}?`} />
          </div>
        </section>
      )}
    </div>
  );
}
