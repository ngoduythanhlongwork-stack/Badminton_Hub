import { ArrowLeft, Lock } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageTitle } from "@/components/app/page-title";
import { TextLink } from "@/components/form/text-link";
import { Room } from "@/components/trust/room";
import { formatMatchDay, formatTimeRange } from "@/lib/format/datetime";
import { getMatch } from "@/lib/matches/data";
import { getMyParticipation } from "@/lib/participations/data";
import { getMe } from "@/lib/players/current";
import { getRoomPage, namesOf } from "@/lib/trust/data";
import { canWrite } from "@/lib/trust/room";

export const metadata: Metadata = { title: "Phòng chat · Badminton Hub" };

type Params = Promise<{ matchId: string }>;

/*
 * "Phòng chat" of a match (plan F9): the Host and the players in it talk about the court, the time
 * and the pairs. Who reads and who writes is the API's rule; the page says which one applies.
 */
export default async function RoomPage({ params }: { params: Params }) {
  const { matchId } = await params;
  const match = await getMatch(matchId);
  if (!match) notFound();
  const [me, room, participation] = await Promise.all([getMe(), getRoomPage(match.id), getMyParticipation(match.id)]);
  if (!me || room.kind === "missing") notFound();
  const now = new Date();
  const isHost = me.account.id === match.hostId;
  const zone = match.venue.timeZone;

  const header = (
    <header className="space-y-2">
      <Link
        href={isHost ? `/matches/${match.id}/manage` : `/matches/${match.id}`}
        className="inline-flex min-h-11 items-center gap-1.5 text-[0.9375rem] font-semibold text-court underline-offset-4 hover:text-court-deep hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        {isHost ? "Quản lý kèo" : "Trang kèo"}
      </Link>
      <PageTitle>Phòng chat</PageTitle>
      <p className="text-[0.9375rem] leading-snug [overflow-wrap:anywhere] text-ink">
        <span className="font-semibold">{match.title}</span>
        <span className="text-ink-muted tabular-nums">
          {" "}
          · {formatTimeRange(match.startAt, match.endAt, zone)}, {lowerFirst(formatMatchDay(match.startAt, zone, now))}
        </span>
      </p>
    </header>
  );

  if (room.kind === "closed") {
    return (
      <div className="max-w-[44rem] space-y-6">
        {header}
        <div className="flex gap-3 border-2 border-ink bg-card p-4">
          <Lock className="mt-0.5 size-5 shrink-0 text-ink" aria-hidden="true" />
          <div className="space-y-2 text-[0.9375rem] leading-relaxed text-ink">
            <p className="font-semibold">Phòng chat chỉ dành cho Host và người đã tham gia kèo.</p>
            <p className="text-ink-muted">
              Người đang chờ duyệt hoặc chờ chuyển cọc vào được sau khi có chỗ. Phòng đóng 30 ngày sau giờ chơi.
            </p>
            <TextLink href={`/matches/${match.id}`}>Về trang kèo</TextLink>
          </div>
        </div>
      </div>
    );
  }

  const writable = canWrite({
    isHost,
    participationStatus: participation?.status ?? null,
    matchStatus: match.status,
    endAt: match.endAt,
    now,
  });
  const names = await namesOf(room.page.items.map((message) => message.senderId).concat(match.hostId));

  return (
    <div className="max-w-[44rem] space-y-6">
      {header}
      {!writable && (
        <p className="border border-border bg-card p-4 text-[0.9375rem] leading-relaxed text-ink">
          {readOnlyNote(match.status, isHost, participation?.status ?? null)}
        </p>
      )}
      <Room
        matchId={match.id}
        initial={room.page}
        names={names}
        viewerId={me.account.id}
        hostId={match.hostId}
        timeZone={zone}
        now={now.toISOString()}
        writable={writable}
      />
    </div>
  );
}

/** Why this account reads but cannot write, in the API's terms (matches room access). */
function readOnlyNote(status: string, isHost: boolean, participation: string | null): string {
  if (status === "CANCELLED") return "Kèo đã hủy nên phòng chỉ còn để đọc.";
  if (isHost || participation === "JOINED" || participation === "CHECKED_IN" || participation === "COMPLETED") {
    return "Phòng chỉ còn để đọc từ 7 ngày sau giờ chơi.";
  }
  if (participation === "NO_SHOW" || participation === "UNKNOWN") {
    return "Bạn không được ghi có mặt ở kèo nên chỉ đọc được các tin đến lúc đó, không viết được.";
  }
  return "Bạn đã rời kèo nên chỉ đọc được các tin đến lúc rời, không viết được.";
}

function lowerFirst(text: string): string {
  return `${text.charAt(0).toLowerCase()}${text.slice(1)}`;
}
