import type { Metadata } from "next";
import { PageTitle } from "@/components/app/page-title";
import { VenueForm } from "@/components/admin/venue-form";
import { requireAdmin } from "@/lib/admin/require";
import { getVenueAreas } from "@/lib/players/current";

export const metadata: Metadata = { title: "Thêm sân · Quản trị · Badminton Hub" };

/** A new venue starts as a draft (plan F10); it is published from its own page once complete. */
export default async function NewVenuePage() {
  await requireAdmin("venues");
  const areas = await getVenueAreas();
  return (
    <div className="space-y-6">
      <PageTitle>Thêm sân</PageTitle>
      <p className="max-w-[60ch] text-base leading-relaxed text-pretty text-ink-muted">
        Sân được lưu ở dạng nháp: người chơi chưa thấy cho tới khi bạn đăng. Chỉ tên sân là bắt buộc lúc này.
      </p>
      <VenueForm venue={null} areas={areas} />
    </div>
  );
}
