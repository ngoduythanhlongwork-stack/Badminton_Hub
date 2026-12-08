import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageTitle } from "@/components/app/page-title";
import { QueueTable } from "@/components/admin/queue";
import { listAdminVenues, listApplications, listCases, type Page } from "@/lib/admin/data";
import { formatCount } from "@/lib/admin/labels";
import { requireAdmin } from "@/lib/admin/require";

export const metadata: Metadata = { title: "Quản trị · Badminton Hub" };

type Row = { label: string; count: Promise<Page<unknown>>; href: string; action: string };

/** "12", or "Hơn 20" when the first page is full: queues are paged, not counted. */
function countOf(page: Page<unknown>): string {
  return page.nextCursor ? `Hơn ${formatCount(page.items.length)}` : formatCount(page.items.length);
}

/*
 * Where an admin starts (plan F10): what is waiting, as a table of queues with how many are in each and
 * a link to work through it. Only the queues this account's permissions open are listed.
 */
export default async function AdminHome() {
  const access = await requireAdmin();
  const rows: Row[] = [];
  if (access.sections.has("organizers")) {
    rows.push({
      label: "Đơn tổ chức kèo chờ duyệt",
      count: listApplications("PENDING"),
      href: "/admin/organizers?status=PENDING",
      action: "Duyệt đơn",
    });
  }
  if (access.sections.has("moderation")) {
    rows.push({ label: "Báo cáo vi phạm mới", count: listCases("SUBMITTED"), href: "/admin/moderation?status=SUBMITTED", action: "Xử lý" });
    rows.push({
      label: "Báo cáo mở lại sau kháng nghị",
      count: listCases("REOPENED"),
      href: "/admin/moderation?status=REOPENED",
      action: "Xử lý",
    });
  }
  if (access.sections.has("venues")) {
    rows.push({ label: "Sân còn ở dạng nháp", count: listAdminVenues("DRAFT"), href: "/admin/venues?status=DRAFT", action: "Xem sân" });
  }
  const counts = await Promise.all(rows.map((row) => row.count));

  return (
    <div className="space-y-6">
      <PageTitle>Quản trị</PageTitle>
      <p className="max-w-[60ch] text-base leading-relaxed text-pretty text-ink-muted">
        Việc đang chờ trong từng hàng đợi. Hàng đợi xếp cũ nhất lên đầu, nên việc chờ lâu nhất luôn được xử lý trước.
      </p>
      <QueueTable caption="Việc đang chờ" head={["Hàng đợi", "Đang chờ", { label: "Mở hàng đợi", hidden: true }]}>
        {rows.map((row, index) => (
          <tr key={row.href}>
            <th scope="row" className="px-4 py-3 text-left align-middle font-semibold text-ink">
              {row.label}
            </th>
            <td className="font-display text-[1.5rem] leading-none font-bold text-ink tabular-nums align-middle!">
              {countOf(counts[index])}
            </td>
            <td className="text-right align-middle!">
              <Link
                href={row.href}
                className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-court underline underline-offset-4 hover:text-court-deep"
              >
                {row.action}
                <span className="sr-only">: {row.label}</span>
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </td>
          </tr>
        ))}
      </QueueTable>
    </div>
  );
}
