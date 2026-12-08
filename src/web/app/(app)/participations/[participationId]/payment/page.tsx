import { ArrowLeft, CircleCheck, CircleDashed, CircleSlash, Clock, Hourglass, SearchX, type LucideIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { DoneNotice } from "@/components/form/done-notice";
import { TextLink } from "@/components/form/text-link";
import { HoldCountdown } from "@/components/payments/hold-countdown";
import { RefreshSoon } from "@/components/payments/refresh-soon";
import { CopyAccount } from "@/components/payments/copy-account";
import { TransferForm } from "@/components/payments/transfer-form";
import { PageTitle } from "@/components/app/page-title";
import { formatMatchDay, formatTimeRange } from "@/lib/format/datetime";
import { formatMoney } from "@/lib/format/money";
import { getMatch } from "@/lib/matches/data";
import type { Match } from "@/lib/matches/labels";
import { getMyParticipation } from "@/lib/participations/data";
import type { Participation } from "@/lib/participations/join-state";
import { getLedger } from "@/lib/payments/data";
import {
  atTime,
  canReport,
  holdDeadline,
  leftOn,
  nowInput,
  obligationState,
  PURPOSE_LABEL,
  reportStatus,
  type Ledger,
  type Obligation,
  type ObligationState,
  type TransferReport,
} from "@/lib/payments/payments";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Chuyển khoản · Badminton Hub" };

type Params = Promise<{ participationId: string }>;
type SearchParams = Promise<{ done?: string; at?: string; match?: string }>;

/** A participation that can still pay: holding a place, or in. */
const PAYING = new Set<Participation["status"]>(["AWAITING_PAYMENT", "JOINED", "CHECKED_IN"]);

/*
 * "Chuyển khoản" (plan F8) for the player who owes the money; anyone else gets "not found". The
 * transfer happens in the player's bank app, so this page says how much, to whom and by when, then
 * takes the player's word that they sent it. Three steps stay apart: the player reports, the Host
 * records what arrived (or that nothing did), and only then is the place theirs. The hold's end is the
 * server's time; the page never moves it.
 */
export default async function PaymentPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const { participationId } = await params;
  const query = await searchParams;
  const ledger = await getLedger(participationId);

  if (!ledger || ledger.obligations.length === 0) {
    // The API writes the amounts from its outbox a moment after joining, and answers 404 until then.
    // The join panel's link names the match, so the page can check the participation is this player's.
    if (!(await preparing(participationId, query.match))) notFound();
    return (
      <div className="space-y-6">
        <PageTitle>Chuyển khoản</PageTitle>
        <p role="status" className="max-w-[40rem] text-[0.9375rem] leading-relaxed text-ink">
          Đang chuẩn bị khoản cần chuyển. Trang sẽ tự tải lại trong giây lát; nếu sau nửa phút vẫn chưa thấy, hãy tải lại trang.
        </p>
        <RefreshSoon />
      </div>
    );
  }

  const matchId = ledger.obligations[0].matchId;
  const [match, participation] = await Promise.all([getMatch(matchId), getMyParticipation(matchId)]);
  if (!match || participation?.id !== participationId) notFound();
  const now = new Date();
  const zone = match.venue.timeZone;
  const paying = PAYING.has(participation.status);
  const instruction = ledger.obligations[0].paymentInstruction;
  const deposit = ledger.obligations.find((obligation) => obligation.purpose === "MATCH_DEPOSIT");
  const depositState = deposit ? obligationState(deposit, ledger.transferReports, ledger.receipts) : null;

  return (
    <div className="space-y-8">
      <Link
        href={`/matches/${match.id}`}
        className="inline-flex min-h-11 items-center gap-1.5 text-[0.9375rem] font-semibold text-court underline-offset-4 hover:text-court-deep hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Trang kèo
      </Link>

      {query.done === "reported" && (
        <DoneNotice key={query.at ?? "reported"}>Đã gửi báo chuyển khoản cho Host. Bạn sẽ có thông báo khi Host xác nhận.</DoneNotice>
      )}

      <header className="max-w-[48rem] space-y-2">
        <PageTitle>Chuyển khoản</PageTitle>
        <p className="text-[1.0625rem] leading-snug font-semibold [overflow-wrap:anywhere] text-ink">{match.title}</p>
        <p className="text-[0.9375rem] text-ink-muted tabular-nums">
          {formatTimeRange(match.startAt, match.endAt, zone)}, {formatMatchDay(match.startAt, zone, now)} · {match.venue.name}
        </p>
      </header>

      <HoldBlock participation={participation} deposit={depositState} currency={match.currency} zone={zone} now={now} />

      <div className="grid gap-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-start">
        {/* Where to send comes first on a phone: the player needs it before the amounts' forms. */}
        {paying && (
          <section aria-labelledby="recipient-heading" className="min-w-0 space-y-3 border-2 border-ink bg-card p-4 sm:p-5 lg:order-2">
            <h2 id="recipient-heading" className="font-display text-[1.5rem] leading-none font-bold text-ink">
              Chuyển cho
            </h2>
            {/* The Host writes it as one line ("Ngân hàng · số tài khoản · tên"); shown one part a line so the number stands out. */}
            <p className="text-[1.0625rem] leading-snug font-semibold whitespace-pre-line [overflow-wrap:anywhere] text-ink select-all">
              {instruction.recipient.split(/\s+·\s+/).join("\n")}
            </p>
            <CopyAccount recipient={instruction.recipient} />
            {instruction.instructions && (
              <p className="text-[0.9375rem] leading-relaxed whitespace-pre-line [overflow-wrap:anywhere] text-ink">
                {instruction.instructions}
              </p>
            )}
            <p className="border-t border-border pt-3 text-sm leading-relaxed text-pretty text-ink-muted">
              Thông tin do Host ghi. Badminton Hub không giữ tiền: bạn chuyển thẳng cho Host, rồi báo ở đây để Host đối chiếu.
            </p>
          </section>
        )}
        <div className="min-w-0 space-y-6 lg:order-1">
          {ledger.obligations.map((obligation) => (
            <ObligationBlock
              key={obligation.id}
              obligation={obligation}
              ledger={ledger}
              match={match}
              paying={paying}
              joined={participation.status !== "AWAITING_PAYMENT"}
              participationId={participationId}
              now={now}
            />
          ))}
          {ledger.refunds.length > 0 && (
            <p className="text-[0.9375rem] text-ink">
              Bạn có khoản được hoàn từ kèo này. <TextLink href="/refunds">Xem hoàn tiền</TextLink>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * Where the place stands while it waits on the deposit, in the server's time: the deadline as the
 * title, then what the player has to do now, read from the deposit's own state (critique F8: after
 * "not found" the next step is the player's, not the Host's). Nothing for a player who is already in.
 */
function HoldBlock({
  participation,
  deposit,
  currency,
  zone,
  now,
}: {
  participation: Participation;
  deposit: ObligationState | null;
  currency: string;
  zone: string;
  now: Date;
}) {
  const hold = participation.hold;
  if (participation.status === "EXPIRED") {
    return (
      <Line icon={CircleSlash} tone="text-destructive" testId="hold" title="Hết giờ giữ chỗ">
        Chỗ đã được trả lại cho kèo. Nếu Host xác nhận đã nhận tiền cọc của bạn sau lúc này, khoản đó thành tiền Host cần hoàn và hiện ở
        trang Hoàn tiền.
      </Line>
    );
  }
  if (participation.status !== "AWAITING_PAYMENT" || !hold || hold.status !== "HELD") return null;
  return (
    <Line
      icon={Hourglass}
      tone="text-ink"
      testId="hold"
      title={
        <>
          Giữ chỗ đến {holdDeadline(hold, zone, now)}
          <HoldCountdown expiresAt={hold.expiresAt} />
        </>
      }
    >
      {holdNext(deposit, currency)} Quá giờ này, chỗ được trả lại cho kèo và không có thông báo.
    </Line>
  );
}

function holdNext(deposit: ObligationState | null, currency: string): string {
  switch (deposit?.kind) {
    case "reported":
      return "Đang chờ Host xác nhận tiền cọc. Bạn có chỗ khi Host xác nhận đã nhận đủ cọc.";
    case "not_found":
      return "Host chưa thấy khoản cọc bạn báo: kiểm tra lại rồi báo lại bên dưới trước giờ này.";
    case "partial":
      return `Host mới nhận ${formatMoney(deposit.received, currency)}, cọc còn thiếu ${formatMoney(deposit.left, currency)}: chuyển thêm rồi báo trước giờ này.`;
    default:
      return "Chuyển tiền cọc rồi báo đã chuyển trước giờ này. Khi bạn báo, chỗ được giữ thêm tới 2 tiếng để Host kiểm tra.";
  }
}

function ObligationBlock({
  obligation,
  ledger,
  match,
  paying,
  joined,
  participationId,
  now,
}: {
  obligation: Obligation;
  ledger: Ledger;
  match: Match;
  paying: boolean;
  /** In the match (not only holding a place): the fee can be paid now. */
  joined: boolean;
  participationId: string;
  now: Date;
}) {
  const zone = match.venue.timeZone;
  const label = PURPOSE_LABEL[obligation.purpose];
  const headingId = `obligation-${obligation.purpose}`;
  const state = obligationState(obligation, ledger.transferReports, ledger.receipts);
  const reports = ledger.transferReports
    .filter((report) => report.obligationId === obligation.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const money = (minor: number) => formatMoney(minor, obligation.currency);
  return (
    <section aria-labelledby={headingId} className="space-y-4 border border-border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id={headingId} className="font-display text-[1.5rem] leading-none font-bold text-ink">
          {label}
        </h2>
        <p className="font-display text-[1.75rem] leading-none font-bold text-ink tabular-nums">{money(obligation.amountMinor)}</p>
      </div>
      <p className="text-[0.9375rem] text-ink-muted">
        {obligation.purpose === "MATCH_DEPOSIT"
          ? `Một phần của phí ${money(match.feeMinor)}, chuyển ngay để Host giữ chỗ cho bạn.`
          : match.depositMinor > 0
            ? `Phí ${money(match.feeMinor)} trừ ${money(match.depositMinor)} tiền cọc, chuyển trước giờ chơi (${atTime(match.startAt, zone, now)}).`
            : `Phí tham gia, chuyển trước giờ chơi (${atTime(match.startAt, zone, now)}).`}
      </p>
      <StateLine state={state} money={money} />
      {/* One form at a time while the place is held: the fee waits until the deposit has made it the player's (critique F8). */}
      {paying && canReport(state) && !joined && obligation.purpose === "MATCH_PAYMENT" && (
        <p className="text-[0.9375rem] text-ink">Chuyển phần này sau khi Host xác nhận tiền cọc.</p>
      )}
      {paying && canReport(state) && (joined || obligation.purpose === "MATCH_DEPOSIT") && (
        <TransferForm
          participationId={participationId}
          obligationId={obligation.id}
          left={leftOn(obligation, ledger.receipts)}
          timeZone={zone}
          now={nowInput(zone, now)}
          again={state.kind === "not_found"}
          label={label}
          currency={obligation.currency}
        />
      )}
      {reports.length > 0 && (
        <div className="space-y-2 border-t border-border pt-4">
          <h3 id={`${headingId}-reports`} className="text-[0.9375rem] font-semibold text-ink">
            Các lần báo chuyển khoản
          </h3>
          <ul aria-labelledby={`${headingId}-reports`} className="space-y-2">
            {reports.map((report) => (
              <ReportItem key={report.id} report={report} ledger={ledger} zone={zone} now={now} money={money} />
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function StateLine({ state, money }: { state: ObligationState; money: (minor: number) => string }) {
  switch (state.kind) {
    case "open":
      return <Line icon={CircleDashed} tone="text-ink-muted" title="Chưa chuyển" />;
    case "reported":
      return (
        <Line icon={Clock} tone="text-ink" title={`Đã báo chuyển ${money(state.reported)}, chờ Host xác nhận`}>
          Host đối chiếu với tài khoản của mình rồi xác nhận. Bạn sẽ có thông báo.
        </Line>
      );
    case "partial":
      return (
        <Line icon={Clock} tone="text-ink" title={`Host đã nhận ${money(state.received)}, còn ${money(state.left)}`}>
          Chuyển phần còn lại rồi báo đã chuyển thêm một lần nữa.
        </Line>
      );
    case "not_found":
      return (
        <Line icon={SearchX} tone="text-destructive" title="Host chưa thấy khoản bạn báo">
          Kiểm tra lại số tiền và mã giao dịch trong ứng dụng ngân hàng, rồi báo lại bên dưới.
        </Line>
      );
    case "received":
      return <Line icon={CircleCheck} tone="text-court" title={`Host đã nhận đủ ${money(state.received)}`} />;
    case "cancelled":
      return <Line icon={CircleSlash} tone="text-ink-muted" title="Không cần chuyển nữa" />;
  }
}

function ReportItem({
  report,
  ledger,
  zone,
  now,
  money,
}: {
  report: TransferReport;
  ledger: Ledger;
  zone: string;
  now: Date;
  money: (minor: number) => string;
}) {
  const reason = report.resolutionReason.trim();
  return (
    <li className="space-y-0.5 border-l-2 border-border pl-3 text-[0.9375rem]">
      <p className="font-semibold text-ink">{reportStatus(report, ledger.receipts, ledger.obligations[0]?.currency ?? "VND")}</p>
      <p className="[overflow-wrap:anywhere] text-ink-muted tabular-nums">
        {money(report.amountMinor)} · mã {report.reference} · chuyển {atTime(report.claimedAt, zone, now)}
      </p>
      {report.status === "NOT_FOUND" && reason && <p className="[overflow-wrap:anywhere] text-ink">Host ghi: {reason}</p>}
    </li>
  );
}

/** A paid match's participation of this player whose amounts the API has not written yet. */
async function preparing(participationId: string, matchId: string | undefined): Promise<boolean> {
  if (!matchId) return false;
  const [match, participation] = await Promise.all([getMatch(matchId), getMyParticipation(matchId)]);
  return Boolean(match && match.feeMinor > 0 && participation?.id === participationId && PAYING.has(participation.status));
}

/** A state as an icon and words, never colour alone (DESIGN.md, Status lines). */
function Line({
  icon: Icon,
  tone,
  title,
  testId,
  children,
}: {
  icon: LucideIcon;
  tone: string;
  title: ReactNode;
  testId?: string;
  children?: ReactNode;
}) {
  return (
    <div data-testid={testId} className="flex max-w-[48rem] gap-3">
      <Icon className={cn("mt-0.5 size-5 shrink-0", tone)} aria-hidden="true" />
      <div className="min-w-0 space-y-1">
        <p className="font-semibold text-pretty text-ink">{title}</p>
        {children && <p className="text-[0.9375rem] leading-relaxed text-pretty text-ink-muted">{children}</p>}
      </div>
    </div>
  );
}
