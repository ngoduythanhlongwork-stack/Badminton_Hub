import { CircleAlert, CircleCheck, Clock, TriangleAlert, Wallet, type LucideIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { PageTitle } from "@/components/app/page-title";
import { DoneNotice } from "@/components/form/done-notice";
import { TextLink } from "@/components/form/text-link";
import { RefundAnswer, RefundSentForm } from "@/components/payments/refund-actions";
import { MascotPanel } from "@/components/app/mascot-panel";
import { formatMoney } from "@/lib/format/money";
import { getMatch } from "@/lib/matches/data";
import type { Match } from "@/lib/matches/labels";
import { getLedger, getMyRefunds, readEach, type Refund } from "@/lib/payments/data";
import type { Ledger } from "@/lib/payments/payments";
import { atTime, nowInput } from "@/lib/payments/payments";
import { getPublicPlayer, type PublicPlayer } from "@/lib/players/current";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Hoàn tiền · Badminton Hub" };

type SearchParams = Promise<{ done?: string; at?: string }>;

const VIETNAM = "Asia/Ho_Chi_Minh";

const DONE: Record<string, string> = {
  sent: "Đã báo hoàn tiền. Người chơi sẽ xác nhận khi thấy tiền về.",
  confirmed: "Đã xác nhận bạn nhận lại tiền.",
  disputed: "Đã báo Host là bạn chưa nhận được tiền, kèm lý do bạn chọn. Hãy liên hệ Host để đối chiếu giao dịch.",
};

/** Why the money goes back, in the words of the person reading. */
const SOURCE: Record<Refund["sourceKind"], string> = {
  CANCELLATION: "Kèo bị hủy, hoặc người chơi rời kèo sớm hay bị mời ra",
  LATE_MONEY: "Tiền cọc được xác nhận sau khi chỗ đã hết giờ giữ",
  OVERPAYMENT: "Host nhận nhiều hơn số cần chuyển",
  ADMIN_DECISION: "Theo quyết định của Admin",
};

/** What needs this account's hand first: refunds to send (Host), refunds to confirm (player). */
function waitsOnMe(refund: Refund): boolean {
  return refund.role === "PAYEE" ? refund.status === "DUE" || refund.status === "OVERDUE" : refund.status === "REPORTED_SENT";
}

/*
 * "Hoàn tiền" (plan F8). A Host owes money back when a paid match is cancelled, a paid player leaves
 * in time or is removed, money arrives after the hold ended, or more arrived than was owed. The Host
 * sends it outside Badminton Hub and reports it with the bank's reference; the player confirms it
 * arrived or disputes it. Both sides read the same states, each in their own words.
 */
export default async function RefundsPage({ searchParams }: { searchParams: SearchParams }) {
  const query = await searchParams;
  const now = new Date();
  const refunds = await getMyRefunds();
  const [people, matches] = await Promise.all([
    readEach(
      refunds.map((refund) => (refund.role === "PAYEE" ? refund.payerId : refund.payeeId)),
      (id) => getPublicPlayer(id),
    ),
    readEach(
      refunds.map((refund) => refund.matchId),
      (id) => getMatch(id),
    ),
  ]);
  // Where the Host can find the player's account: the references of the transfers they confirmed.
  const owing = refunds.filter((refund) => refund.role === "PAYEE" && waitsOnMe(refund));
  const ledgers = await readEach(
    owing.map((refund) => refund.participationId),
    (id) => getLedger(id),
  );
  const order = (a: Refund, b: Refund) => Number(waitsOnMe(b)) - Number(waitsOnMe(a)) || b.updatedAt.localeCompare(a.updatedAt);
  const toSend = refunds.filter((refund) => refund.role === "PAYEE").sort(order);
  const toReceive = refunds.filter((refund) => refund.role === "PAYER").sort(order);
  const done = DONE[query.done ?? ""];
  const row = (refund: Refund) => (
    <RefundRow
      key={refund.id}
      refund={refund}
      other={people.get(refund.role === "PAYEE" ? refund.payerId : refund.payeeId)}
      match={matches.get(refund.matchId)}
      paidWith={paidWith(ledgers.get(refund.participationId))}
      now={now}
    />
  );

  return (
    <div className="space-y-8">
      <PageTitle>Hoàn tiền</PageTitle>
      {done && <DoneNotice key={`${query.done}-${query.at ?? ""}`}>{done}</DoneNotice>}

      {toSend.length > 0 && (
        <Region id="send-heading" title="Bạn cần hoàn">
          <p className="max-w-[44rem] text-[0.9375rem] leading-relaxed text-pretty text-ink-muted">
            Chuyển lại cho người chơi trong 48 giờ, rồi báo đã hoàn kèm mã giao dịch.
          </p>
          <ul className="space-y-2">{toSend.map(row)}</ul>
        </Region>
      )}
      {toReceive.length > 0 && (
        <Region id="receive-heading" title="Bạn được hoàn">
          <ul className="space-y-2">{toReceive.map(row)}</ul>
        </Region>
      )}
      {refunds.length === 0 && (
        <MascotPanel pose="wave" data-testid="refunds-empty" className="max-w-[44rem]">
          <p className="font-display text-[1.5rem] leading-tight font-bold text-ink">Không có khoản hoàn tiền nào</p>
          <p className="mt-2 text-[0.9375rem] leading-relaxed text-pretty text-ink-muted">
            Tiền được hoàn khi kèo có phí bị hủy, khi người chơi rời kèo trước giờ chơi ít nhất 6 tiếng hoặc bị mời ra, khi tiền cọc được
            xác nhận sau lúc hết giờ giữ chỗ, hoặc khi Host nhận nhiều hơn số cần chuyển. Chỉ số tiền Host đã xác nhận nhận được mới được
            hoàn.
          </p>
        </MascotPanel>
      )}
      <p>
        <TextLink href="/payments">Về trang Thanh toán</TextLink>
      </p>
    </div>
  );
}

function RefundRow({
  refund,
  other,
  match,
  paidWith,
  now,
}: {
  refund: Refund;
  other?: PublicPlayer;
  match?: Match;
  paidWith: string[];
  now: Date;
}) {
  const zone = match?.venue.timeZone ?? VIETNAM;
  const amount = formatMoney(refund.amountMinor, refund.currency);
  const payee = refund.role === "PAYEE";
  const name = other?.displayName ?? (payee ? "Người chơi" : "Host");
  const status = payee ? hostStatus(refund, name, zone, now) : playerStatus(refund, zone, now);
  return (
    <li className="flex flex-col gap-4 border border-border bg-card p-4 sm:p-5">
      <div className="min-w-0 space-y-1">
        <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="font-display text-[1.375rem] leading-none font-bold text-ink tabular-nums">{amount}</span>
          <span className="font-semibold [overflow-wrap:anywhere] text-ink">{payee ? `cho ${name}` : `từ ${name}`}</span>
        </p>
        <p className="text-[0.9375rem] leading-snug [overflow-wrap:anywhere] text-ink">
          {match ? (
            <Link
              href={payee ? `/matches/${match.id}/manage` : `/matches/${match.id}`}
              className="font-semibold text-court underline underline-offset-4 hover:text-court-deep"
            >
              {match.title}
            </Link>
          ) : (
            "Không tải được tên kèo"
          )}
        </p>
        <p className="text-sm text-ink-muted">{SOURCE[refund.sourceKind]}</p>
      </div>
      <Status icon={status.icon} tone={status.tone} title={status.title}>
        {status.detail}
      </Status>
      {payee && waitsOnMe(refund) && (
        <RefundSentForm
          refundId={refund.id}
          amount={amount}
          amountMinor={refund.amountMinor}
          name={name}
          timeZone={zone}
          now={nowInput(zone, now)}
          paidWith={paidWith}
        />
      )}
      {!payee && waitsOnMe(refund) && <RefundAnswer refundId={refund.id} amount={amount} match={match?.title ?? ""} />}
    </li>
  );
}

type StatusText = { icon: LucideIcon; tone: string; title: string; detail?: string };

function sent(refund: Refund, zone: string, now: Date): string {
  return [refund.sentReference && `Mã giao dịch ${refund.sentReference}`, refund.sentAt && `chuyển ${atTime(refund.sentAt, zone, now)}`]
    .filter(Boolean)
    .join(" · ");
}

function hostStatus(refund: Refund, name: string, zone: string, now: Date): StatusText {
  switch (refund.status) {
    case "DUE":
      return { icon: Wallet, tone: "text-ink", title: `Cần hoàn trước ${atTime(refund.dueAt, zone, now)}` };
    case "OVERDUE":
      return {
        icon: TriangleAlert,
        tone: "text-destructive",
        title: `Đã quá hạn hoàn (${atTime(refund.dueAt, zone, now)})`,
        detail: "Hoàn sớm nhất có thể.",
      };
    case "REPORTED_SENT":
      return { icon: Clock, tone: "text-ink", title: "Chờ người chơi xác nhận", detail: sent(refund, zone, now) };
    case "CONFIRMED":
      return { icon: CircleCheck, tone: "text-court", title: `${name} đã xác nhận nhận lại tiền`, detail: sent(refund, zone, now) };
    case "DISPUTED":
      return {
        icon: CircleAlert,
        tone: "text-destructive",
        title: `${name} báo chưa nhận được: ${refund.disputeReason}`,
        detail: `Badminton Hub chỉ ghi lại việc này, không xử lý thay. Liên hệ người chơi để đối chiếu${refund.sentReference ? ` giao dịch mã ${refund.sentReference}` : ""}.`,
      };
  }
}

function playerStatus(refund: Refund, zone: string, now: Date): StatusText {
  switch (refund.status) {
    case "DUE":
      return { icon: Clock, tone: "text-ink", title: `Host cần hoàn trước ${atTime(refund.dueAt, zone, now)}` };
    case "OVERDUE":
      return { icon: TriangleAlert, tone: "text-destructive", title: `Host đã quá hạn hoàn (${atTime(refund.dueAt, zone, now)})` };
    case "REPORTED_SENT":
      return {
        icon: Wallet,
        tone: "text-ink",
        title: "Host báo đã hoàn",
        detail: `${sent(refund, zone, now)}. Kiểm tra tài khoản rồi xác nhận.`,
      };
    case "CONFIRMED":
      return { icon: CircleCheck, tone: "text-court", title: "Đã nhận lại tiền", detail: sent(refund, zone, now) };
    case "DISPUTED":
      return {
        icon: CircleAlert,
        tone: "text-destructive",
        title: `Bạn đã báo chưa nhận được: ${refund.disputeReason}`,
        detail: `${sent(refund, zone, now)}. Badminton Hub chỉ ghi lại việc này, không xử lý thay: hãy liên hệ Host để đối chiếu.`,
      };
  }
}

function Status({ icon: Icon, tone, title, children }: { icon: LucideIcon; tone: string; title: string; children?: ReactNode }) {
  return (
    <div className="flex gap-3">
      <Icon className={cn("mt-0.5 size-5 shrink-0", tone)} aria-hidden="true" />
      <div className="min-w-0 space-y-0.5">
        <p className="font-semibold [overflow-wrap:anywhere] text-ink">{title}</p>
        {children && <p className="text-[0.9375rem] leading-relaxed [overflow-wrap:anywhere] text-ink-muted">{children}</p>}
      </div>
    </div>
  );
}

function Region({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="max-w-[56rem] space-y-3">
      <h2 id={id} className="font-display text-[1.5rem] leading-none font-bold text-ink">
        {title}
      </h2>
      {children}
    </section>
  );
}

/** The references of the player's transfers the Host confirmed, newest first. */
function paidWith(ledger: Ledger | undefined): string[] {
  if (!ledger) return [];
  const confirmed = new Set(ledger.receipts.map((receipt) => receipt.transferReportId));
  return ledger.transferReports
    .filter((report) => confirmed.has(report.id))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((report) => report.reference);
}
