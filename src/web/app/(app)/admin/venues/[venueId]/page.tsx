import { CircleCheck, EyeOff, FilePen } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { publishVenue } from "@/app/(app)/admin/actions";
import { PageTitle } from "@/components/app/page-title";
import { CommandButton } from "@/components/admin/command-panel";
import { HideVenue } from "@/components/admin/commands";
import { AdminSection } from "@/components/admin/queue";
import { VenueForm } from "@/components/admin/venue-form";
import { DoneNotice } from "@/components/form/done-notice";
import { TextLink } from "@/components/form/text-link";
import { missingForPublish } from "@/lib/admin/commands";
import { getAdminVenue, whoIs } from "@/lib/admin/data";
import { formatStamp, VENUE_STATUS } from "@/lib/admin/labels";
import { requireAdmin } from "@/lib/admin/require";
import { getVenueAreas } from "@/lib/players/current";

export const metadata: Metadata = { title: "Sân · Quản trị · Badminton Hub" };

type Params = Promise<{ venueId: string }>;
type SearchParams = Promise<{ done?: string; at?: string }>;

const DONE: Record<string, string> = {
  created: "Đã lưu sân ở dạng nháp. Người chơi chưa thấy sân này.",
  saved: "Đã lưu thay đổi.",
  published: "Đã đăng sân. Người chơi tìm thấy sân này và Host tạo kèo ở đây được.",
  hidden: "Đã ẩn sân. Các kèo đã tạo ở đây vẫn giữ nguyên.",
};

const STATUS_ICON = { DRAFT: FilePen, PUBLISHED: CircleCheck, HIDDEN: EyeOff } as const;

const NOTE = "text-[0.9375rem] leading-relaxed text-pretty text-ink-muted";

/*
 * One venue (plan F10): its status and the one command that changes it (publish a draft or a hidden
 * venue, hide a published one), then the editor and who manages it. Assigning managers stays in the
 * API for now: it records no reason, which the console asks for every permission change.
 */
export default async function AdminVenuePage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  await requireAdmin("venues");
  const { venueId } = await params;
  const [venue, areas, query] = await Promise.all([getAdminVenue(venueId), getVenueAreas(), searchParams]);
  if (!venue) notFound();
  const managers = await whoIs(venue.managers.map((manager) => manager.accountId));
  const missing = missingForPublish(venue);
  const done = query.done ? DONE[query.done] : undefined;
  const StatusIcon = STATUS_ICON[venue.status];

  return (
    <div className="space-y-10">
      {done && <DoneNotice key={`${query.done}-${query.at ?? ""}`}>{done}</DoneNotice>}

      <header className="space-y-3">
        <PageTitle className="text-balance [overflow-wrap:anywhere]">{venue.name}</PageTitle>
        <p className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <span className="inline-flex items-center gap-2 font-semibold text-ink">
            <StatusIcon className={venue.status === "PUBLISHED" ? "size-5 text-court" : "size-5"} aria-hidden="true" />
            <span data-testid="venue-status">{VENUE_STATUS[venue.status]}</span>
          </span>
          {venue.status === "PUBLISHED" && <TextLink href={`/venues/${venue.id}`}>Xem trang sân</TextLink>}
        </p>
      </header>

      <AdminSection id="status-heading" title="Hiển thị với người chơi" className="max-w-[44rem]">
        {venue.status === "PUBLISHED" ? (
          <>
            <p className={NOTE}>Người chơi tìm thấy sân này và Host tạo kèo ở đây được.</p>
            <HideVenue venueId={venue.id} />
          </>
        ) : missing.length > 0 ? (
          // Publishing waits until the venue has what the API needs; the editor below is where it is added.
          <p data-testid="publish-missing" className="text-[0.9375rem] leading-relaxed text-pretty text-ink">
            Chưa đăng được. Điền thêm ở phần Thông tin sân rồi lưu: <span className="font-semibold">{missing.join(", ")}</span>.
          </p>
        ) : (
          <>
            <p className={NOTE}>
              {venue.status === "HIDDEN"
                ? "Sân đang ẩn. Đăng lại để người chơi tìm thấy và Host tạo kèo ở đây."
                : "Đủ thông tin để đăng. Sau khi đăng, người chơi tìm thấy sân này."}
            </p>
            <CommandButton label="Đăng sân" pending="Đang đăng…" action={publishVenue} fields={{ venueId: venue.id }} />
          </>
        )}
      </AdminSection>

      <AdminSection id="edit-heading" title="Thông tin sân">
        <VenueForm venue={venue} areas={areas} />
      </AdminSection>

      <AdminSection id="managers-heading" title="Người quản lý sân" className="max-w-[44rem]">
        {venue.managers.length === 0 ? (
          <p className={NOTE}>
            Chưa có ai được giao quản lý riêng sân này. Bảng quản trị chưa giao được người quản lý; việc này vẫn làm qua API.
          </p>
        ) : (
          <ul className="divide-y divide-border border border-border bg-card">
            {venue.managers.map((manager) => (
              <li key={manager.accountId} className="flex flex-wrap justify-between gap-x-4 gap-y-1 px-4 py-3">
                <span className="font-semibold [overflow-wrap:anywhere]">{managers.get(manager.accountId)}</span>
                <span className="text-[0.875rem] text-ink-muted tabular-nums">Từ {formatStamp(manager.assignedAt)}</span>
              </li>
            ))}
          </ul>
        )}
      </AdminSection>
    </div>
  );
}
