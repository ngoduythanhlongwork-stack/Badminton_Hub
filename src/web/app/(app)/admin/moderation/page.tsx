import type { Metadata } from "next";
import Link from "next/link";
import { PageTitle } from "@/components/app/page-title";
import { EmptyQueue, FilterNav, Pager, QueueTable } from "@/components/admin/queue";
import { displayNames, listCases, whoIs } from "@/lib/admin/data";
import { CASE_FILTERS, CASE_REASON, CASE_STATUS, formatStamp, pickFilter, SUBJECT_TYPE } from "@/lib/admin/labels";
import { requireAdmin } from "@/lib/admin/require";
import { getMe } from "@/lib/players/current";

export const metadata: Metadata = { title: "Báo cáo vi phạm · Quản trị · Badminton Hub" };

type SearchParams = Promise<{ status?: string | string[]; cursor?: string | string[] }>;

/*
 * The moderation queue (plan F10), oldest first as the API lists it, new cases by default. A row opens
 * the case, where it is taken, decided and corrected. Who holds a case is shown, since a case held by
 * another admin cannot be taken over.
 */
export default async function ModerationPage({ searchParams }: { searchParams: SearchParams }) {
  await requireAdmin("moderation");
  const params = await searchParams;
  const status = pickFilter(CASE_FILTERS, params.status, "SUBMITTED");
  const cursor = typeof params.cursor === "string" ? params.cursor : undefined;
  const [page, me] = await Promise.all([listCases(status, cursor), getMe()]);
  const [assignees, targets] = await Promise.all([
    whoIs(page.items.flatMap((item) => (item.assigneeId && item.assigneeId !== me?.account.id ? [item.assigneeId] : []))),
    // Who each report is about, so a player reported again and again stands out in the queue.
    displayNames(page.items.flatMap((item) => (item.targetActorId ? [item.targetActorId] : []))),
  ]);

  return (
    <div className="space-y-6">
      <PageTitle>Báo cáo vi phạm</PageTitle>
      <FilterNav base="/admin/moderation" filters={CASE_FILTERS} current={status} />
      {page.items.length === 0 ? (
        <EmptyQueue allHref={status ? "/admin/moderation?status=all" : undefined}>
          {status === "SUBMITTED" ? "Không có báo cáo mới." : "Không có báo cáo nào ở trạng thái này."}
        </EmptyQueue>
      ) : (
        <QueueTable caption="Báo cáo vi phạm, cũ nhất trước" head={["Gửi lúc", "Báo cáo", "Trạng thái", "Người xử lý"]}>
          {page.items.map((item) => (
            <tr key={item.id}>
              <td className="whitespace-nowrap text-ink-muted tabular-nums">{formatStamp(item.createdAt)}</td>
              <td className="min-w-[16rem]">
                <Link
                  href={`/admin/moderation/${item.id}`}
                  aria-describedby={`about-${item.id}`}
                  className="font-semibold text-court underline underline-offset-4 hover:text-court-deep"
                >
                  {SUBJECT_TYPE[item.subjectType]} · {CASE_REASON[item.reason]}
                </Link>
                <p id={`about-${item.id}`} className="mt-1 text-[0.875rem] [overflow-wrap:anywhere] text-ink">
                  Về: {item.targetActorId ? (targets.get(item.targetActorId) ?? "người chơi chưa có hồ sơ công khai") : "không rõ ai"}
                </p>
                <p className="mt-1 line-clamp-2 text-[0.875rem] [overflow-wrap:anywhere] text-ink-muted">{item.description}</p>
              </td>
              <td className="whitespace-nowrap">{CASE_STATUS[item.status]}</td>
              <td className="min-w-[8rem] [overflow-wrap:anywhere]">
                {!item.assigneeId ? (
                  <span className="text-ink-muted">Chưa có</span>
                ) : item.assigneeId === me?.account.id ? (
                  <span className="font-semibold">Bạn</span>
                ) : (
                  assignees.get(item.assigneeId)
                )}
              </td>
            </tr>
          ))}
        </QueueTable>
      )}
      <Pager base="/admin/moderation" status={status || "all"} cursor={cursor} nextCursor={page.nextCursor} />
    </div>
  );
}
