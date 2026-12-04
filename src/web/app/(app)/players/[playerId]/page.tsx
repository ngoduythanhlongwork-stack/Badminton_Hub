import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TextLink } from "@/components/form/text-link";
import { PlayerSummary } from "@/components/players/player-summary";
import { getPublicPlayer } from "@/lib/players/current";
import { isLiveSession } from "@/lib/session/options";
import { getSession } from "@/lib/session/session";

type Params = Promise<{ playerId: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const player = await getPublicPlayer((await params).playerId);
  return { title: player ? `${player.displayName} · Badminton Hub` : "Không tìm thấy người chơi · Badminton Hub" };
}

/** Public player profile (D-09): only what a Host or another player needs to decide, nothing private. Guests may view it. */
export default async function PlayerPage({ params }: { params: Params }) {
  const player = await getPublicPlayer((await params).playerId);
  if (!player) notFound();
  const session = await getSession();
  const own = isLiveSession(session) && session.accountId === player.accountId;
  return (
    <div className="max-w-[48rem] space-y-6">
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
      {own && (
        <p className="text-[0.9375rem] text-ink-muted">
          Đây là cách người khác thấy hồ sơ của bạn. <TextLink href="/profile">Về trang hồ sơ</TextLink>
        </p>
      )}
    </div>
  );
}
