import { CircleCheck, Clock, Gavel, RotateCcw, Search, type LucideIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PageTitle } from "@/components/app/page-title";
import { DoneNotice } from "@/components/form/done-notice";
import { AppealPanel } from "@/components/reports/appeal-panel";
import { listMyCases, type MyModerationCase } from "@/lib/admin/data";
import { appealOpen, CASE_REASON, formatStamp, SUBJECT_TYPE } from "@/lib/admin/labels";
import { getMe } from "@/lib/players/current";

export const metadata: Metadata = { title: "Báo cáo của tôi · Badminton Hub" };

type SearchParams = Promise<{ cursor?: string | string[]; done?: string; at?: string }>;

/** Where the case is, said to the player with an icon, never colour alone. */
const STATUS: Record<MyModerationCase["status"], { label: string; icon: LucideIcon }> = {
  SUBMITTED: { label: "Đang chờ Admin xem", icon: Clock },
  IN_REVIEW: { label: "Admin đang xem", icon: Search },
  DECIDED: { label: "Admin đã quyết định", icon: Gavel },
  RESOLVED: { label: "Đã xử lý xong", icon: CircleCheck },
  REOPENED: { label: "Đang xem lại sau kháng nghị", icon: RotateCcw },
};

function CaseItem({ item, now }: { item: MyModerationCase; now: Date }) {
  const status = STATUS[item.status];
  const Icon = status.icon;
  const open = appealOpen(item.appealableUntil, now);
  return (
    <li className="space-y-3 border border-border bg-card p-4 sm:p-5">
      <h2 className="font-display text-[1.5rem] leading-tight font-bold text-balance text-ink">
        {SUBJECT_TYPE[item.subjectType]} · {CASE_REASON[item.reason]}
      </h2>
      <p className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <span className="inline-flex items-center gap-2 font-semibold text-ink">
          <Icon className={item.status === "RESOLVED" ? "size-5 text-court" : "size-5"} aria-hidden="true" />
          {status.label}
        </span>
        <span className="text-[0.875rem] text-ink-muted tabular-nums">
          {item.role === "REPORTER" ? "Bạn gửi lúc" : "Báo cáo về bạn, gửi lúc"} {formatStamp(item.createdAt)}
        </span>
      </p>
      {item.description && (
        <p className="leading-relaxed whitespace-pre-line [overflow-wrap:anywhere] text-ink-muted">
          <span className="font-semibold text-ink">Bạn đã viết: </span>
          {item.description}
        </p>
      )}
      {item.decision && (
        <div className="border-t border-border pt-3">
          <p className="text-[0.875rem] font-semibold text-ink-muted">Admin ghi</p>
          <p className="mt-1 leading-relaxed whitespace-pre-line [overflow-wrap:anywhere] text-ink">{item.decision}</p>
        </div>
      )}
      {item.appealed ? (
        <p className="text-[0.9375rem] text-ink-muted">Đã có kháng nghị cho báo cáo này. Mỗi báo cáo chỉ được kháng nghị một lần.</p>
      ) : open && item.appealableUntil ? (
        <div className="space-y-3 border-t border-border pt-3">
          <p className="text-[0.9375rem] leading-relaxed text-pretty text-ink">
            Kháng nghị được tới <span className="font-semibold tabular-nums">{formatStamp(item.appealableUntil)}</span>. Mỗi báo cáo chỉ
            được kháng nghị một lần, bởi bạn hoặc bên kia.
          </p>
          <AppealPanel caseId={item.id} />
        </div>
      ) : item.appealableUntil ? (
        <p className="text-[0.9375rem] text-ink-muted">Đã hết hạn kháng nghị lúc {formatStamp(item.appealableUntil)}.</p>
      ) : null}
    </li>
  );
}

/*
 * "Báo cáo của tôi" (plan F10): the reports a player sent, and the ones about them once an admin has
 * decided them, newest first. A reporter sees what they wrote; the reported player never sees who
 * reported them or what was written. A decision can be appealed once per case, within 7 days.
 */
export default async function ReportsPage({ searchParams }: { searchParams: SearchParams }) {
  const me = await getMe();
  if (!me) redirect("/login?next=%2Freports");
  const query = await searchParams;
  const cursor = typeof query.cursor === "string" ? query.cursor : undefined;
  const page = await listMyCases(cursor);
  const now = new Date();

  return (
    <div className="max-w-[44rem] space-y-6">
      {query.done === "appealed" && (
        <DoneNotice key={query.at ?? ""}>Đã gửi kháng nghị. Báo cáo quay lại hàng đợi để Admin xem lại.</DoneNotice>
      )}
      <PageTitle>Báo cáo của tôi</PageTitle>
      <p className="text-base leading-relaxed text-pretty text-ink-muted">
        Báo cáo bạn đã gửi, và báo cáo về bạn sau khi Admin xử lý. Bạn có 7 ngày sau quyết định để kháng nghị.
      </p>
      {page.items.length === 0 ? (
        <div className="space-y-2 border border-border bg-card p-5">
          <p className="font-display text-[1.5rem] leading-tight font-bold text-ink">Chưa có báo cáo nào.</p>
          <p className="text-[0.9375rem] leading-relaxed text-ink-muted">
            Bạn báo cáo được từ trang kèo, hồ sơ người chơi hoặc một tin nhắn trong phòng chat.
          </p>
        </div>
      ) : (
        <ul aria-label="Báo cáo" className="space-y-3">
          {page.items.map((item) => (
            <CaseItem key={item.id} item={item} now={now} />
          ))}
        </ul>
      )}
      {(page.nextCursor || cursor) && (
        <nav aria-label="Trang" className="flex flex-wrap gap-x-6 gap-y-3">
          {page.nextCursor && (
            <Link
              href={`/reports?cursor=${encodeURIComponent(page.nextCursor)}`}
              className="min-h-11 content-center font-semibold text-court underline underline-offset-4"
            >
              Xem báo cáo cũ hơn
            </Link>
          )}
          {cursor && (
            <Link href="/reports" className="min-h-11 content-center font-semibold text-court underline underline-offset-4">
              Về báo cáo mới nhất
            </Link>
          )}
        </nav>
      )}
    </div>
  );
}
