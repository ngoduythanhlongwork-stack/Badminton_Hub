import { ArrowRight, Clock, SearchX, Wallet, type LucideIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { PageTitle } from "@/components/app/page-title";
import { DoneNotice } from "@/components/form/done-notice";
import { TextLink } from "@/components/form/text-link";
import { TransferConfirmation } from "@/components/payments/transfer-confirmation";
import { buttonVariants } from "@/components/ui/button";
import { MascotPanel } from "@/components/app/mascot-panel";
import { formatMatchDay, formatTimeRange } from "@/lib/format/datetime";
import { formatMoney } from "@/lib/format/money";
import { getMatch } from "@/lib/matches/data";
import { getParticipants } from "@/lib/matches/hosting";
import { getActivity, type ActivityItem } from "@/lib/participations/data";
import { getLedger, getMyRefunds, getPendingReports, readEach, type PayeeTransferReport } from "@/lib/payments/data";
import { atTime, lateWarning, PURPOSE_LABEL, totals, type Totals } from "@/lib/payments/payments";
import { getPublicPlayer } from "@/lib/players/current";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Thanh toán · Badminton Hub" };

type SearchParams = Promise<{ done?: string; who?: string; amount?: string; at?: string }>;

/** A participation that may still owe money for an upcoming match. */
const PAYING = new Set<ActivityItem["participationStatus"]>(["AWAITING_PAYMENT", "JOINED", "CHECKED_IN"]);
const VIETNAM = "Asia/Ho_Chi_Minh";

/*
 * "Thanh toán" (plan F8): where every payment notification leads. What waits on this account comes
 * first: as a Host, players' transfer reports to answer; as a player, upcoming matches with money still
 * owed. Refunds live on their own page; this one says when one needs attention.
 */
export default async function PaymentsPage({ searchParams }: { searchParams: SearchParams }) {
  const query = await searchParams;
  const now = new Date();
  const [pending, upcoming, refunds] = await Promise.all([getPendingReports(), getActivity("upcoming"), getMyRefunds()]);

  const mine = upcoming.filter((item) => item.role === "PLAYER" && item.participationId && PAYING.has(item.participationStatus));
  // One unreadable ledger must not take the page down: that match just does not show here.
  const ledgers = await Promise.all(mine.map((item) => getLedger(item.participationId!).catch(() => null)));
  const owing = mine.flatMap((item, index) => {
    const ledger = ledgers[index];
    const money = ledger ? totals(ledger) : null;
    return money && money.left > 0 ? [{ item, money, currency: ledger!.obligations[0]?.currency ?? "VND" }] : [];
  });

  const [names, matches, rosters] = await Promise.all([
    readEach(pending.map((report) => report.payerId).concat(query.who ? [query.who] : []), (id) => getPublicPlayer(id)),
    readEach(
      pending.map((report) => report.matchId),
      (id) => getMatch(id),
    ),
    // Whether each reporting player still holds a place: confirming money for one who does not means a refund.
    readEach(
      pending.map((report) => report.matchId),
      (id) => getParticipants(id),
    ),
  ]);
  const statusOf = (report: PayeeTransferReport) =>
    rosters.get(report.matchId)?.find((participant) => participant.id === report.participationId)?.status;
  const toSend = refunds.filter((refund) => refund.role === "PAYEE" && (refund.status === "DUE" || refund.status === "OVERDUE")).length;
  const toConfirm = refunds.filter((refund) => refund.role === "PAYER" && refund.status === "REPORTED_SENT").length;
  const ordered = [...pending].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const done = doneText(query, names.get(query.who ?? "")?.displayName ?? "người chơi");

  return (
    <div className="space-y-8">
      <PageTitle>Thanh toán</PageTitle>
      {done && <DoneNotice key={`${query.done}-${query.at ?? ""}`}>{done}</DoneNotice>}

      {ordered.length > 0 && (
        <Region id="confirm-heading" title="Cần bạn xác nhận" count={ordered.length}>
          <p className="max-w-[44rem] text-[0.9375rem] leading-relaxed text-pretty text-ink-muted">
            Người chơi báo đã chuyển cho bạn. Mở ứng dụng ngân hàng, tìm khoản theo mã giao dịch, rồi ghi nhận đúng số bạn thấy.
          </p>
          <ul className="space-y-2">
            {ordered.map((report) => (
              <PendingReport
                key={report.id}
                report={report}
                name={names.get(report.payerId)?.displayName ?? "Người chơi"}
                warning={lateWarning(statusOf(report), report.purpose, names.get(report.payerId)?.displayName ?? "Người chơi")}
                title={matches.get(report.matchId)?.title ?? "Kèo của bạn"}
                zone={matches.get(report.matchId)?.venue.timeZone ?? VIETNAM}
                now={now}
              />
            ))}
          </ul>
        </Region>
      )}

      {owing.length > 0 && (
        <Region id="pay-heading" title="Bạn cần chuyển" count={owing.length}>
          <ul className="space-y-2">
            {owing.map(({ item, money, currency }) => (
              <Owed key={item.participationId} item={item} money={money} currency={currency} now={now} />
            ))}
          </ul>
        </Region>
      )}

      {(toSend > 0 || toConfirm > 0) && (
        <section aria-labelledby="refund-heading" className="max-w-[56rem] space-y-3 border-2 border-ink bg-card p-4 sm:p-5">
          <h2 id="refund-heading" className="font-display text-[1.5rem] leading-none font-bold text-ink">
            Hoàn tiền
          </h2>
          <ul className="space-y-1 text-[0.9375rem] text-ink">
            {toSend > 0 && <li>Bạn cần hoàn {toSend} khoản cho người chơi.</li>}
            {toConfirm > 0 && <li>Host đã báo hoàn {toConfirm} khoản, chờ bạn xác nhận đã nhận.</li>}
          </ul>
          <Link href="/refunds" className={cn(buttonVariants({ variant: "outline", size: "sm" }), "max-sm:w-full")}>
            Đến trang Hoàn tiền
            <ArrowRight aria-hidden="true" />
          </Link>
        </section>
      )}

      {ordered.length === 0 && owing.length === 0 && toSend === 0 && toConfirm === 0 && (
        <MascotPanel pose="wave" data-testid="payments-empty" className="max-w-[44rem]">
          <p className="font-display text-[1.5rem] leading-tight font-bold text-ink">Không có khoản nào đang chờ</p>
          <p className="mt-2 text-[0.9375rem] leading-relaxed text-pretty text-ink-muted">
            Khi bạn tham gia kèo có phí, khoản cần chuyển hiện ở đây. Nếu bạn là Host, các lần người chơi báo đã chuyển cũng hiện ở đây để
            bạn xác nhận.
          </p>
        </MascotPanel>
      )}

      {toSend === 0 && toConfirm === 0 && (
        <p>
          <TextLink href="/refunds">Xem các khoản hoàn tiền</TextLink>
        </p>
      )}
    </div>
  );
}

function doneText(query: { done?: string; amount?: string }, name: string): string | null {
  switch (query.done) {
    case "received": {
      const amount = Number(query.amount);
      return Number.isSafeInteger(amount) && amount > 0
        ? `Đã ghi nhận ${formatMoney(amount, "VND")} từ ${name}. Người chơi sẽ có thông báo.`
        : `Đã ghi nhận tiền của ${name}.`;
    }
    case "notfound":
      return `Đã báo ${name} là bạn chưa thấy tiền. Người chơi sẽ đọc lý do bạn ghi và có thể báo lại.`;
    default:
      return null;
  }
}

function PendingReport({
  report,
  name,
  warning,
  title,
  zone,
  now,
}: {
  report: PayeeTransferReport;
  name: string;
  warning?: string;
  title: string;
  zone: string;
  now: Date;
}) {
  const amount = formatMoney(report.amountMinor, report.currency);
  return (
    <li className="flex flex-col gap-4 border border-border bg-card p-4 sm:p-5">
      <div className="min-w-0 space-y-1">
        <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="font-semibold [overflow-wrap:anywhere] text-ink">{name}</span>
          <span className="font-display text-[1.375rem] leading-none font-bold text-ink tabular-nums">{amount}</span>
        </p>
        <p className="text-[0.9375rem] leading-snug [overflow-wrap:anywhere] text-ink">
          {PURPOSE_LABEL[report.purpose]} ·{" "}
          <Link
            href={`/matches/${report.matchId}/manage`}
            className="font-semibold text-court underline underline-offset-4 hover:text-court-deep"
          >
            {title}
          </Link>
        </p>
        <p className="text-sm leading-snug [overflow-wrap:anywhere] text-ink-muted tabular-nums">
          Mã giao dịch <span className="font-semibold text-ink">{report.reference}</span> · chuyển {atTime(report.claimedAt, zone, now)}
        </p>
      </div>
      <TransferConfirmation
        report={{ id: report.id, amountMinor: report.amountMinor, currency: report.currency }}
        name={name}
        warning={warning}
        context={{ matchId: report.matchId, participationId: report.participationId, payerId: report.payerId, back: "payments" }}
      />
    </li>
  );
}

function Owed({ item, money, currency, now }: { item: ActivityItem; money: Totals; currency: string; now: Date }) {
  const amount = (minor: number) => formatMoney(minor, currency);
  const [Icon, line]: [LucideIcon, string] =
    money.reported > 0
      ? [Clock, `Đã báo chuyển ${amount(money.reported)}, chờ Host xác nhận`]
      : money.notFound
        ? [SearchX, "Host chưa thấy khoản bạn báo: kiểm tra rồi báo lại"]
        : [Wallet, money.depositLeft > 0 ? "Chuyển tiền cọc để giữ chỗ" : "Chuyển trước giờ chơi"];
  // While the deposit is short, that is the number that keeps the place; the rest waits until the Host confirms it.
  const due = money.depositLeft > 0 ? `Cọc còn ${amount(money.depositLeft)}` : `Còn ${amount(money.left)}`;
  return (
    <li className="flex flex-col gap-3 border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
      <div className="min-w-0 space-y-1">
        <p className="text-[1.0625rem] leading-snug font-semibold [overflow-wrap:anywhere] text-ink">{item.title}</p>
        <p className="text-sm text-ink-muted tabular-nums">
          {formatTimeRange(item.startAt, item.endAt, item.timeZone)}, {formatMatchDay(item.startAt, item.timeZone, now)} · {item.venueName}
        </p>
        <p className="flex gap-2 text-[0.9375rem] text-ink">
          <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>
            <span className="font-semibold tabular-nums">{due}</span> · {line}
          </span>
        </p>
      </div>
      <Link
        href={`/participations/${item.participationId}/payment`}
        className={cn(buttonVariants({ variant: "court", size: "sm" }), "shrink-0 max-sm:w-full")}
      >
        Chuyển khoản
        <span className="sr-only"> cho {item.title}</span>
      </Link>
    </li>
  );
}

function Region({ id, title, count, children }: { id: string; title: string; count: number; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="max-w-[56rem] space-y-3">
      <h2 id={id} className="font-display text-[1.5rem] leading-none font-bold text-ink">
        {title}
        <span className="tabular-nums"> ({count})</span>
      </h2>
      {children}
    </section>
  );
}
