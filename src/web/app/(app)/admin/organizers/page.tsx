import type { Metadata } from "next";
import Link from "next/link";
import { PageTitle } from "@/components/app/page-title";
import { EmptyQueue, FilterNav, Pager, QueueTable } from "@/components/admin/queue";
import { displayNames, listApplications } from "@/lib/admin/data";
import { APPLICATION_FILTERS, APPLICATION_STATUS, formatStamp, pickFilter } from "@/lib/admin/labels";
import { requireAdmin } from "@/lib/admin/require";

export const metadata: Metadata = { title: "Đơn tổ chức kèo · Quản trị · Badminton Hub" };

type SearchParams = Promise<{ status?: string | string[]; cursor?: string | string[] }>;

/*
 * Organizer applications (plan F10), oldest first as the API lists them, pending by default. A row
 * opens the applicant's account, where the application is decided with a reason. The API sends ids,
 * not names; the name comes from the public profile when the applicant has one.
 */
/** An email breaks after its "@" rather than mid-word when the column is narrow. */
function Contact({ value }: { value: string }) {
  const at = value.indexOf("@");
  if (at < 0) return value;
  return (
    <>
      {value.slice(0, at + 1)}
      <wbr />
      {value.slice(at + 1)}
    </>
  );
}

export default async function OrganizersPage({ searchParams }: { searchParams: SearchParams }) {
  const access = await requireAdmin("organizers");
  const params = await searchParams;
  const status = pickFilter(APPLICATION_FILTERS, params.status, "PENDING");
  const cursor = typeof params.cursor === "string" ? params.cursor : undefined;
  const page = await listApplications(status, cursor);
  const names = await displayNames(page.items.map((item) => item.accountId));

  return (
    <div className="space-y-6">
      <PageTitle>Đơn tổ chức kèo</PageTitle>
      <FilterNav base="/admin/organizers" filters={APPLICATION_FILTERS} current={status} />
      {page.items.length === 0 ? (
        <EmptyQueue allHref={status ? "/admin/organizers?status=all" : undefined}>
          {status === "PENDING" ? "Không còn đơn nào chờ duyệt." : "Không có đơn nào ở trạng thái này."}
        </EmptyQueue>
      ) : (
        <QueueTable caption="Đơn tổ chức kèo, cũ nhất trước" head={["Gửi lúc", "Người gửi", "Trạng thái", "Vì sao muốn tổ chức"]}>
          {page.items.map((item) => {
            const name = names.get(item.accountId) ?? "Chưa có hồ sơ công khai";
            const contactId = `contact-${item.id}`;
            return (
              <tr key={item.id}>
                <td className="whitespace-nowrap text-ink-muted tabular-nums">{formatStamp(item.submittedAt)}</td>
                <td className="min-w-[12rem]">
                  {access.manageAccounts ? (
                    <Link
                      href={`/admin/accounts/${item.accountId}`}
                      aria-describedby={contactId}
                      className="font-semibold text-court underline underline-offset-4 hover:text-court-deep"
                    >
                      {name}
                    </Link>
                  ) : (
                    <span className="font-semibold">{name}</span>
                  )}
                  <p id={contactId} className="mt-1 text-[0.875rem] text-ink-muted [overflow-wrap:anywhere]">
                    <Contact value={item.contact} />
                  </p>
                </td>
                <td className="whitespace-nowrap">{APPLICATION_STATUS[item.status]}</td>
                <td className="min-w-[13rem]">
                  <p className="line-clamp-3 [overflow-wrap:anywhere]">{item.reason}</p>
                </td>
              </tr>
            );
          })}
        </QueueTable>
      )}
      <Pager base="/admin/organizers" status={status || "all"} cursor={cursor} nextCursor={page.nextCursor} />
    </div>
  );
}
