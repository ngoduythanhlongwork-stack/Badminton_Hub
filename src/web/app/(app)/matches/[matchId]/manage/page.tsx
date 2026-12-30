import { ArrowDown, ArrowLeft, CircleX, FilePen, MessagesSquare, ShieldAlert } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { cancelHostedMatch, decideParticipant } from "@/app/(app)/matches/hosting-actions";
import { DoneNotice } from "@/components/form/done-notice";
import { TextLink } from "@/components/form/text-link";
import { PublishButton, RequestActions } from "@/components/host/manage-controls";
import { TransferConfirmation } from "@/components/payments/transfer-confirmation";
import { ReasonToggle } from "@/components/host/reason-panel";
import { MatchFacts } from "@/components/matches/match-facts";
import { MatchStatusBadge } from "@/components/matches/match-status";
import { LevelRuler, levelIndex } from "@/components/players/level-insignia";
import { PlayerAvatar } from "@/components/players/player-summary";
import { AttendanceButtons } from "@/components/trust/attendance";
import { buttonVariants } from "@/components/ui/button";
import { formatClock, formatMatchDay, formatTimeRange } from "@/lib/format/datetime";
import { formatMoney } from "@/lib/format/money";
import {
  CANCEL_MATCH_REASONS,
  decisionsOpen,
  groupParticipants,
  playersToTell,
  REMOVE_REASONS,
  type Participant,
} from "@/lib/matches/authoring";
import { getOwnMatch, getParticipants } from "@/lib/matches/hosting";
import { levelRank, type Match } from "@/lib/matches/labels";
import { getPublicPlayer, type PublicPlayer } from "@/lib/players/current";
import { RELIABILITY, SKILL_LEVELS, labelOf } from "@/lib/players/labels";
import { PARTICIPATION_STATUS } from "@/lib/participations/join-state";
import { getLedger, getPendingReports, type PayeeTransferReport } from "@/lib/payments/data";
import { atTime, lateWarning, payeeLine, PURPOSE_LABEL, totals } from "@/lib/payments/payments";
import { attendancePhase, attendanceWindow } from "@/lib/trust/review";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Quản lý kèo · Badminton Hub" };

type Params = Promise<{ matchId: string }>;
type SearchParams = Promise<{ done?: string; who?: string; amount?: string; at?: string }>;

/** What the last command did, said once at the top after the action's redirect; `name` is the player it was about. */
const DONE: Record<string, (name: string) => string> = {
  saved: () => "Đã lưu nháp. Xem lại rồi đăng khi đã sẵn sàng.",
  publish: () => "Đã đăng kèo. Người chơi đã thấy kèo trong danh sách tìm kèo.",
  update: () => "Đã lưu thay đổi.",
  approve: (name) => `Đã nhận ${name} vào kèo.`,
  reject: (name) => `Đã từ chối yêu cầu của ${name}. Người chơi thấy lý do bạn ghi ở trang kèo.`,
  remove: (name) => `Đã mời ${name} ra khỏi kèo. Người chơi thấy lý do bạn ghi ở trang kèo.`,
  cancel: () => "Đã hủy kèo.",
  drop: () => "Đã hủy nháp.",
  received: (name) => `Đã ghi nhận tiền của ${name}. Người chơi sẽ có thông báo.`,
  notfound: (name) => `Đã báo ${name} là bạn chưa thấy tiền. Người chơi sẽ đọc lý do bạn ghi và có thể báo lại.`,
};

/**
 * The results Tách cheers for: something the Host made happen for the match. Never a refusal or a
 * removal, and never money (DESIGN.md, Illustration: Tách).
 */
const CHEER = new Set(["publish", "approve"]);

/** Where a paid player's money stands, for the Host: one line, and the reports waiting on an answer. */
type Money = { line: string | null; waiting: PayeeTransferReport[] };

/** People whose money the Host follows: holding a place or in. */
const PAYING = new Set<Participant["status"]>(["AWAITING_PAYMENT", "JOINED", "CHECKED_IN"]);

/*
 * "Quản lý kèo" (plan F7) for the match's Host only; anyone else gets "not found". A draft is shown
 * as players will see it, with publish, edit and drop. A published match lists its people by where
 * they stand: requests first, because they wait on the Host. Decisions close at the start (the API's
 * match_not_open). Every command re-reads the API; nothing is shown as done before it answers.
 */
export default async function ManageMatchPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const match = await getOwnMatch((await params).matchId);
  if (!match) notFound();
  const query = await searchParams;
  const now = new Date();
  const draft = match.status === "DRAFT";
  const cancelled = match.status === "CANCELLED";
  const participants = draft ? [] : await getParticipants(match.id);
  const players = await playersFor(participants, match.hostId);
  const open = decisionsOpen(match, now);
  const subject = participants.find((participant) => participant.id === query.who);
  const subjectName = subject ? nameOf(players.get(subject.playerId)) : "người chơi";
  const received = Number(query.amount);
  const done =
    query.done === "received" && Number.isSafeInteger(received) && received > 0
      ? `Đã ghi nhận ${formatMoney(received, match.currency)} từ ${subjectName}. Người chơi sẽ có thông báo.`
      : DONE[query.done ?? ""]?.(subjectName);
  const money = match.feeMinor > 0 && !draft ? await moneyFor(match, participants) : new Map<string, Money>();

  return (
    <div className="space-y-8">
      <Link
        // A draft, or a cancelled match, has no public page worth going back to.
        href={draft || cancelled ? "/activity?view=hosted" : `/matches/${match.id}`}
        className="inline-flex min-h-11 items-center gap-1.5 text-[0.9375rem] font-semibold text-court underline-offset-4 hover:text-court-deep hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        {draft || cancelled ? "Kèo bạn tổ chức" : "Trang kèo"}
      </Link>

      {done && (
        <DoneNotice key={`${query.done}-${query.at ?? ""}`} cheer={CHEER.has(query.done ?? "")}>
          {done}
        </DoneNotice>
      )}

      <header className="max-w-[48rem] space-y-3">
        <h1 className="font-display text-[2.25rem] leading-[1.05] font-bold text-balance [overflow-wrap:anywhere] text-ink sm:text-[2.75rem]">
          {match.title}
        </h1>
        <div data-testid="manage-state" className="space-y-1">
          <p className="flex flex-wrap items-baseline gap-x-3 gap-y-2">
            <span className="font-display text-[1.75rem] leading-none font-bold tabular-nums">
              {formatTimeRange(match.startAt, match.endAt, match.venue.timeZone)}
            </span>
            <span className="text-[0.9375rem] font-semibold text-ink-muted">
              {formatMatchDay(match.startAt, match.venue.timeZone, now)}
            </span>
            {draft ? (
              <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink">
                <FilePen className="size-4 shrink-0" aria-hidden="true" />
                Nháp
              </span>
            ) : (
              <MatchStatusBadge status={match.status} />
            )}
          </p>
          <p className="text-[0.9375rem] text-ink-muted">
            {draft ? (
              "Chỉ bạn thấy kèo này. Người chơi chỉ thấy sau khi bạn đăng."
            ) : (
              <span className="font-semibold text-ink tabular-nums">
                {match.occupied}/{match.capacity} người
              </span>
            )}
          </p>
        </div>
        {!draft && (
          <Link href={`/matches/${match.id}/room`} className={cn(buttonVariants({ variant: "outline", size: "sm" }), "max-sm:w-full")}>
            <MessagesSquare aria-hidden="true" />
            Phòng chat
          </Link>
        )}
      </header>

      {draft ? (
        <DraftReview match={match} />
      ) : (
        <Published match={match} participants={participants} players={players} money={money} open={open} />
      )}
    </div>
  );
}

function DraftReview({ match }: { match: Match }) {
  return (
    <div className="space-y-8">
      {/* On a phone the publish box sits after the whole preview: say up here where it is, as the join strip does (critique). */}
      <div className="flex items-center justify-between gap-4 border border-border bg-card px-4 py-3 lg:hidden">
        <p className="min-w-0 text-[0.9375rem] font-semibold text-ink">Xem lại rồi đăng ở cuối trang.</p>
        <a href="#publish" className={cn(buttonVariants({ size: "sm" }), "shrink-0")}>
          Đến phần đăng
          <ArrowDown aria-hidden="true" />
        </a>
      </div>
      <div className="grid gap-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-start">
        <section aria-labelledby="preview-heading" className="min-w-0 space-y-6">
          <h2 id="preview-heading" className="font-display text-[1.5rem] leading-none font-bold text-ink">
            Người chơi sẽ thấy
          </h2>
          <div className="space-y-2.5">
            <MatchFacts match={match} />
            <p className="flex gap-2.5 text-sm leading-relaxed text-ink">
              <ShieldAlert className="mt-0.5 size-4 shrink-0 text-ink-muted" aria-hidden="true" />
              <span>Host tự xác nhận đã có sân; Badminton Hub không bảo đảm việc đặt sân.</span>
            </p>
          </div>
          <Prose title="Về kèo này">{match.description}</Prose>
          <Prose title="Luật của Host">{match.rules}</Prose>
        </section>
        <section
          id="publish"
          aria-labelledby="publish-heading"
          className="min-w-0 scroll-mt-24 space-y-4 border-2 border-ink bg-card p-4 sm:p-5"
        >
          <h2 id="publish-heading" className="font-display text-[1.5rem] leading-none font-bold text-ink">
            Đăng kèo
          </h2>
          <p className="text-[0.9375rem] leading-relaxed text-pretty text-ink">
            Khi đăng, kèo hiện trong danh sách tìm kèo
            {match.joinMode === "APPROVAL_REQUIRED" ? " và người chơi gửi yêu cầu để bạn duyệt." : " và người chơi tham gia được ngay."}
            {match.hostPlays && " Bạn giữ một chỗ trong kèo."} Sau khi đăng, bạn chỉ sửa được mô tả, số chỗ và liên hệ.
          </p>
          {match.hostContact ? (
            <>
              <p className="text-[0.9375rem] leading-relaxed text-pretty text-ink">
                Người đã gửi yêu cầu sẽ thấy liên hệ của bạn:{" "}
                <span className="font-semibold [overflow-wrap:anywhere]">{match.hostContact}</span>
              </p>
              <PublishButton matchId={match.id} />
            </>
          ) : (
            // A draft from before contacts existed: the API would refuse it without saying why.
            <p className="text-[0.9375rem] leading-relaxed text-pretty text-ink">
              Nháp này chưa có liên hệ của bạn. <TextLink href={`/matches/${match.id}/edit`}>Thêm liên hệ</TextLink> rồi đăng.
            </p>
          )}
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-border pt-4">
            <Link href={`/matches/${match.id}/edit`} className={cn(buttonVariants({ variant: "outline", size: "sm" }), "max-sm:w-full")}>
              Sửa nháp
            </Link>
            <ReasonToggle
              label="Hủy nháp"
              heading="Hủy nháp này?"
              legend=""
              presets={[]}
              confirm="Xác nhận hủy nháp"
              pending="Đang hủy…"
              dismiss="Giữ nháp"
              action={cancelHostedMatch}
              fields={{ matchId: match.id }}
              withReason={false}
            >
              <p className="text-[0.9375rem] leading-relaxed text-ink">Nháp sẽ bị bỏ. Chưa ai thấy kèo này nên không ai nhận thông báo.</p>
            </ReasonToggle>
          </div>
        </section>
      </div>
    </div>
  );
}

function Published({
  match,
  participants,
  players,
  money,
  open,
}: {
  match: Match;
  participants: Participant[];
  players: Map<string, PublicPlayer>;
  money: Map<string, Money>;
  open: boolean;
}) {
  const groups = groupParticipants(participants, match.hostId);
  const told = playersToTell(participants, match.hostId);
  const full = match.status === "FULL";
  const cancelled = match.status === "CANCELLED";
  const edit = `/matches/${match.id}/edit`;
  const now = new Date();
  const attending = attendancePhase(match.startAt, match.endAt, now) === "open";
  return (
    <div className="space-y-8">
      {cancelled ? (
        <p className="flex max-w-[48rem] gap-2.5 border-2 border-destructive bg-card p-4 text-[0.9375rem] leading-relaxed text-ink">
          <CircleX className="mt-0.5 size-5 shrink-0 text-destructive" aria-hidden="true" />
          <span>Kèo đã hủy: không còn trong danh sách tìm kèo và không mở lại được. Người đã tham gia đã nhận thông báo kèm lý do.</span>
        </p>
      ) : (
        !open && (
          <p className="max-w-[48rem] text-[0.9375rem] leading-relaxed text-ink-muted">
            Kèo đã bắt đầu: không nhận thêm, không mời ra, không hủy được nữa.
          </p>
        )
      )}

      {groups.pending.length > 0 && (
        <Group
          title="Chờ duyệt"
          count={groups.pending.length}
          note={
            full && open ? (
              <>
                Kèo đã đủ người. <TextLink href={edit}>Tăng số chỗ</TextLink> để duyệt thêm.
              </>
            ) : null
          }
        >
          {groups.pending.map((participant) => (
            <Row
              key={participant.id}
              participant={participant}
              player={players.get(participant.playerId)}
              extra={requestFacts(participant, players.get(participant.playerId), match)}
            >
              {open && (
                <RequestActions
                  matchId={match.id}
                  participationId={participant.id}
                  name={nameOf(players.get(participant.playerId))}
                  canApprove={!full}
                />
              )}
            </Row>
          ))}
        </Group>
      )}

      {/* A cancelled match nobody had joined (a dropped draft, too) has no people to list. */}
      {!(cancelled && participants.length === 0) && (
        <Group title="Đã tham gia" count={groups.joined.length} note={attendanceNote(match, groups.joined, now)}>
          {groups.joined.length === 0 && (
            <p className="text-[0.9375rem] text-ink-muted">
              {match.hostPlays ? "Chưa có ai ngoài bạn." : "Chưa có ai."}
              {open && " Kèo đang hiện trong danh sách tìm kèo."}
            </p>
          )}
          {groups.joined.map((participant) => (
            <Row
              key={participant.id}
              participant={participant}
              player={players.get(participant.playerId)}
              status
              money={
                money.has(participant.id) && (
                  <MoneyBlock
                    match={match}
                    participant={participant}
                    money={money.get(participant.id)!}
                    name={nameOf(players.get(participant.playerId))}
                  />
                )
              }
              attendance={<Attendance match={match} participant={participant} name={nameOf(players.get(participant.playerId))} now={now} />}
            >
              {/* Hidden once attendance opens (30 minutes before the start): one slip beside "Có mặt" / "Vắng" must not open the removal (critique F12). */}
              {open && !attending && (participant.status === "JOINED" || participant.status === "AWAITING_PAYMENT") && (
                <ReasonToggle
                  label="Mời ra"
                  who={nameOf(players.get(participant.playerId))}
                  heading={`Mời ${nameOf(players.get(participant.playerId))} ra khỏi kèo?`}
                  legend="Lý do mời ra"
                  presets={REMOVE_REASONS}
                  confirm="Xác nhận mời ra"
                  pending="Đang mời ra…"
                  dismiss="Thôi"
                  action={decideParticipant}
                  fields={{ matchId: match.id, participationId: participant.id, decision: "remove" }}
                >
                  <p className="text-[0.9375rem] text-ink">
                    Chỗ được trả lại cho kèo. Người chơi sẽ đọc lý do này ở trang kèo.
                    {match.feeMinor > 0 && " Số tiền bạn đã xác nhận nhận được của người này sẽ thành khoản cần hoàn trong 48 giờ."}
                  </p>
                </ReasonToggle>
              )}
            </Row>
          ))}
        </Group>
      )}

      {groups.left.length > 0 && (
        // Folded away: these people need nothing from the Host. The summary names the region.
        <section aria-labelledby="group-left" className="max-w-[56rem] border-t border-border pt-4">
          {/* Opened when someone here still has a transfer waiting on the Host: it must not hide behind the fold. */}
          <details open={groups.left.some((participant) => (money.get(participant.id)?.waiting.length ?? 0) > 0)}>
            <summary
              id="group-left"
              className="min-h-11 cursor-pointer py-2 text-[0.9375rem] font-semibold text-court underline-offset-4 hover:underline"
            >
              Đã rời hoặc không nhận <span className="tabular-nums">({groups.left.length})</span>
            </summary>
            <ul className="mt-3 space-y-2">
              {groups.left.map((participant) => (
                <Row
                  key={participant.id}
                  participant={participant}
                  player={players.get(participant.playerId)}
                  status
                  money={
                    money.has(participant.id) && (
                      <MoneyBlock
                        match={match}
                        participant={participant}
                        money={money.get(participant.id)!}
                        name={nameOf(players.get(participant.playerId))}
                      />
                    )
                  }
                />
              ))}
            </ul>
          </details>
        </section>
      )}

      {open && (
        // After the people: the requests wait on the Host, changing or cancelling the match does not (critique).
        <section aria-labelledby="change-heading" className="max-w-[56rem] space-y-3 border-t border-border pt-6">
          <h2 id="change-heading" className="font-display text-[1.5rem] leading-none font-bold text-ink">
            Sửa hoặc hủy kèo
          </h2>
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-start">
            <Link href={edit} className={cn(buttonVariants({ variant: "outline", size: "sm" }), "max-sm:w-full")}>
              Sửa mô tả, số chỗ, liên hệ
            </Link>
            <ReasonToggle
              label="Hủy kèo"
              heading="Hủy kèo này?"
              legend="Lý do hủy kèo"
              presets={CANCEL_MATCH_REASONS}
              confirm="Xác nhận hủy kèo"
              pending="Đang hủy kèo…"
              dismiss="Không hủy nữa"
              action={cancelHostedMatch}
              fields={{ matchId: match.id }}
            >
              <p className="text-[0.9375rem] leading-relaxed text-pretty text-ink">
                {told > 0
                  ? `${told} người chơi đã tham gia sẽ nhận thông báo kèo bị hủy, kèm lý do bạn chọn.`
                  : "Chưa có người chơi nào giữ chỗ, nên không ai nhận thông báo."}
                {match.feeMinor > 0 && " Số tiền bạn đã xác nhận nhận được của từng người sẽ thành khoản cần hoàn trong 48 giờ."} Không thể
                mở lại kèo đã hủy.
              </p>
            </ReasonToggle>
          </div>
        </section>
      )}
    </div>
  );
}

function Group({ title, count, note, children }: { title: string; count: number; note?: ReactNode; children: ReactNode }) {
  const id = `group-${title.replace(/\s+/g, "-")}`;
  return (
    <section aria-labelledby={id} className="max-w-[56rem] space-y-3">
      <h2 id={id} className="font-display text-[1.5rem] leading-none font-bold text-ink">
        {title} <span className="tabular-nums">({count})</span>
      </h2>
      {/* Outside the list: a <ul> holds only its rows (axe "list"). */}
      {note && <p className="text-[0.9375rem] leading-relaxed text-pretty text-ink">{note}</p>}
      {count > 0 ? <ul className="space-y-2">{children}</ul> : children}
    </section>
  );
}

function Row({
  participant,
  player,
  status,
  extra = [],
  money,
  attendance,
  children,
}: {
  participant: Participant;
  player?: PublicPlayer;
  status?: boolean;
  /** Whether the player came (F9): the Host's answer, or when the Host can give it. */
  attendance?: ReactNode;
  /** A paid player's money: where it stands and the transfers waiting on the Host (F8). */
  money?: ReactNode;
  /** More facts for the second line (a request's fit and when it came). */
  extra?: string[];
  children?: ReactNode;
}) {
  const name = nameOf(player);
  const level = player ? labelOf(SKILL_LEVELS, player.skillLevel) : null;
  const reason = participant.decisionReason?.trim();
  return (
    <li className="flex flex-col gap-3 border border-border bg-card p-4 sm:flex-row sm:flex-wrap sm:items-center">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <PlayerAvatar name={player?.displayName} avatar={player?.avatar} size="sm" />
        <div className="min-w-0">
          <p className="font-semibold [overflow-wrap:anywhere] text-ink">
            {player ? <TextLink href={`/players/${participant.playerId}`}>{name}</TextLink> : name}
          </p>
          <p className="text-sm leading-snug text-ink-muted">
            {player && <LevelRuler min={levelIndex(player.skillLevel)} max={levelIndex(player.skillLevel)} className="mr-2 -mt-0.5" />}
            {[level, player && RELIABILITY[player.reliability].label, status && PARTICIPATION_STATUS[participant.status], ...extra]
              .filter(Boolean)
              .join(" · ")}
          </p>
          {status && reason && <p className="mt-0.5 text-sm leading-snug [overflow-wrap:anywhere] text-ink-muted">Lý do: {reason}</p>}
        </div>
      </div>
      {attendance}
      {money}
      {children && (
        // An open reason panel takes the row's full width, under the player it is about (critique F1).
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-end sm:has-[section]:basis-full sm:has-[section]:justify-start">
          {children}
        </div>
      )}
    </li>
  );
}

function Prose({ title, children }: { title: string; children: string }) {
  if (!children.trim()) return null;
  return (
    <section className="space-y-2">
      <h3 className="font-display text-[1.25rem] leading-none font-bold text-ink">{title}</h3>
      <p className="max-w-[40rem] text-[0.9375rem] leading-relaxed whitespace-pre-line [overflow-wrap:anywhere] text-ink">{children}</p>
    </section>
  );
}

/** What the Host weighs on a request: whether the level fits the match (said only when it does not) and when it came, in venue time. */
function requestFacts(participant: Participant, player: PublicPlayer | undefined, match: Match): string[] {
  const facts: string[] = [];
  if (player) {
    const rank = levelRank(player.skillLevel);
    if (rank < match.minLevel || rank > match.maxLevel) facts.push("Ngoài trình độ kèo");
  }
  const zone = match.venue.timeZone;
  const day = formatMatchDay(participant.createdAt, zone, new Date());
  facts.push(`Gửi ${formatClock(participant.createdAt, zone)}, ${day.charAt(0).toLowerCase()}${day.slice(1)}`);
  return facts;
}

function nameOf(player: PublicPlayer | undefined): string {
  return player?.displayName ?? "Người chơi";
}

/** Names, levels and reliability for the rows: the participant list carries only player ids. */
async function playersFor(participants: Participant[], hostId: string): Promise<Map<string, PublicPlayer>> {
  const ids = [...new Set(participants.map((p) => p.playerId).filter((id) => id !== hostId))];
  const found = await Promise.all(ids.map((id) => getPublicPlayer(id).catch(() => null)));
  return new Map(found.flatMap((player, index) => (player ? [[ids[index], player] as const] : [])));
}

/** The paid player's money in their row: one line, then each transfer they reported with the Host's three answers. */
function MoneyBlock({ match, participant, money, name }: { match: Match; participant: Participant; money: Money; name: string }) {
  const zone = match.venue.timeZone;
  const now = new Date();
  const hold =
    participant.status === "AWAITING_PAYMENT" && participant.holdExpiresAt
      ? `giữ chỗ đến ${atTime(participant.holdExpiresAt, zone, now)}`
      : null;
  const line = [money.line, hold].filter(Boolean).join(" · ");
  return (
    <div className="space-y-3 sm:order-last sm:basis-full">
      {line && (
        <p data-testid="payment-state" className="text-[0.9375rem] leading-snug font-semibold [overflow-wrap:anywhere] text-ink">
          {line}
        </p>
      )}
      {money.waiting.map((report) => (
        <div key={report.id} className="space-y-3 border-t border-border pt-3">
          <p className="text-[0.9375rem] leading-snug [overflow-wrap:anywhere] text-ink tabular-nums">
            {PURPOSE_LABEL[report.purpose]} {formatMoney(report.amountMinor, report.currency)} · mã{" "}
            <span className="font-semibold">{report.reference}</span> · chuyển {atTime(report.claimedAt, zone, now)}
          </p>
          <TransferConfirmation
            report={{ id: report.id, amountMinor: report.amountMinor, currency: report.currency }}
            name={name}
            warning={lateWarning(participant.status, report.purpose, name)}
            context={{ matchId: match.id, participationId: participant.id, payerId: report.payerId, back: "manage" }}
          />
        </div>
      ))}
    </div>
  );
}

/**
 * Each paying player's ledger and the reports waiting on the Host, read once for the page. Someone whose
 * place is gone (expired, left, removed) is included only while a report of theirs still waits: the
 * Host must still answer it, with a warning about what confirming it means.
 */
async function moneyFor(match: Match, participants: Participant[]): Promise<Map<string, Money>> {
  const pending = await getPendingReports(match.id);
  const waitingFor = (participant: Participant) => pending.filter((report) => report.participationId === participant.id);
  const shown = participants.filter(
    (participant) => participant.playerId !== match.hostId && (PAYING.has(participant.status) || waitingFor(participant).length > 0),
  );
  // An unreadable ledger only drops that player's money line; the rest of the page still works.
  const ledgers = await Promise.all(
    shown.map((participant) => (PAYING.has(participant.status) ? getLedger(participant.id).catch(() => null) : null)),
  );
  return new Map(
    shown.map((participant, index) => {
      const ledger = ledgers[index];
      return [
        participant.id,
        { line: ledger ? payeeLine(totals(ledger), match.currency) : null, waiting: waitingFor(participant) },
      ] as const;
    }),
  );
}

/** Statuses the Host can still answer for; the API takes a changed answer until the window closes. */
const ANSWERABLE = new Set<Participant["status"]>(["JOINED", "CHECKED_IN", "NO_SHOW"]);

/** What the Host reads above the people once the match is close: when attendance opens or closes, and what it does. */
function attendanceNote(match: Match, joined: Participant[], now: Date): string | null {
  if (match.status === "CANCELLED" || !joined.some((participant) => ANSWERABLE.has(participant.status))) return null;
  const phase = attendancePhase(match.startAt, match.endAt, now);
  if (phase !== "open") return null;
  const { closesAt } = attendanceWindow(match.startAt, match.endAt);
  return `Điểm danh từng người, đổi được đến ${atTime(closesAt, match.venue.timeZone, now)}. Có mặt: thêm 1 trận đã chơi trên hồ sơ và tăng độ tin cậy. Vắng: giảm độ tin cậy.`;
}

/**
 * The attendance line of a player in the match (F9): before the window, when it opens; inside it, the
 * Host's answer and the two buttons; after it, what was recorded. Nothing for someone still paying.
 */
function Attendance({ match, participant, name, now }: { match: Match; participant: Participant; name: string; now: Date }) {
  if (match.status === "CANCELLED" || participant.status === "AWAITING_PAYMENT") return null;
  const zone = match.venue.timeZone;
  const phase = attendancePhase(match.startAt, match.endAt, now);
  const answerable = phase === "open" && ANSWERABLE.has(participant.status);
  const current = participant.status === "CHECKED_IN" ? "present" : participant.status === "NO_SHOW" ? "absent" : null;
  let line: string;
  if (phase === "before") line = `Điểm danh mở lúc ${atTime(attendanceWindow(match.startAt, match.endAt).opensAt, zone, now)}`;
  else if (participant.status === "CHECKED_IN" || participant.status === "COMPLETED") line = "Có mặt";
  else if (participant.status === "NO_SHOW") line = "Vắng";
  else if (answerable) line = "Chưa điểm danh";
  else line = "Host không ghi điểm danh";
  return (
    <div className="flex flex-col gap-2 border-t border-border pt-3 sm:order-last sm:basis-full sm:flex-row sm:items-center sm:justify-between">
      {/* Polite: the answer is recorded without leaving the row, so the change is announced here. */}
      <p data-testid="attendance-state" aria-live="polite" className="text-[0.9375rem] leading-snug font-semibold text-ink tabular-nums">
        {line}
      </p>
      {answerable && <AttendanceButtons matchId={match.id} participationId={participant.id} name={name} current={current} />}
    </div>
  );
}
