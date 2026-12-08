import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageTitle } from "@/components/app/page-title";
import { EmptyQueue, FilterNav, Pager, QueueTable } from "@/components/admin/queue";
import { buttonVariants } from "@/components/ui/button";
import { listAdminVenues } from "@/lib/admin/data";
import { pickFilter, VENUE_FILTERS, VENUE_STATUS } from "@/lib/admin/labels";
import { requireAdmin } from "@/lib/admin/require";

export const metadata: Metadata = { title: "Sân · Quản trị · Badminton Hub" };

type SearchParams = Promise<{ status?: string | string[]; cursor?: string | string[] }>;

/** Every venue in any status (plan F10), oldest first; a row opens the editor with publish and hide. */
export default async function AdminVenuesPage({ searchParams }: { searchParams: SearchParams }) {
  await requireAdmin("venues");
  const params = await searchParams;
  const status = pickFilter(VENUE_FILTERS, params.status, "");
  const cursor = typeof params.cursor === "string" ? params.cursor : undefined;
  const page = await listAdminVenues(status, cursor);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <PageTitle>Sân</PageTitle>
        <Link href="/admin/venues/new" className={buttonVariants({ variant: "court" })}>
          <Plus aria-hidden="true" />
          Thêm sân
        </Link>
      </div>
      <FilterNav base="/admin/venues" filters={VENUE_FILTERS} current={status} />
      {page.items.length === 0 ? (
        <EmptyQueue allHref={status ? "/admin/venues" : undefined}>
          {status ? "Không có sân nào ở trạng thái này." : "Chưa có sân nào."}
        </EmptyQueue>
      ) : (
        <QueueTable caption="Sân, cũ nhất trước" head={["Sân", "Khu vực", "Địa chỉ", "Trạng thái"]}>
          {page.items.map((venue) => (
            <tr key={venue.id}>
              <td className="min-w-[12rem]">
                <Link
                  href={`/admin/venues/${venue.id}`}
                  className="font-semibold text-court underline underline-offset-4 hover:text-court-deep"
                >
                  {venue.name}
                </Link>
              </td>
              <td className="min-w-[8rem] [overflow-wrap:anywhere]">{venue.area || <span className="text-ink-muted">Chưa có</span>}</td>
              <td className="min-w-[12rem] [overflow-wrap:anywhere]">{venue.address || <span className="text-ink-muted">Chưa có</span>}</td>
              <td className="whitespace-nowrap">{VENUE_STATUS[venue.status]}</td>
            </tr>
          ))}
        </QueueTable>
      )}
      <Pager base="/admin/venues" status={status} cursor={cursor} nextCursor={page.nextCursor} />
    </div>
  );
}
