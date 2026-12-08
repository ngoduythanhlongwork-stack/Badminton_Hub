import type { Metadata } from "next";
import type { ReactNode } from "react";
import { PageTitle } from "@/components/app/page-title";
import { AdminSection } from "@/components/admin/queue";
import { getMetrics } from "@/lib/admin/data";
import { formatCount, formatRate } from "@/lib/admin/labels";
import { requireAdmin } from "@/lib/admin/require";

export const metadata: Metadata = { title: "Số liệu · Quản trị · Badminton Hub" };

type Row = { label: string; value: number; rate?: string; note: string };

function MetricTable({ caption, rows, withRate }: { caption: string; rows: Row[]; withRate: boolean }) {
  return (
    <div className="overflow-x-auto border border-border bg-card">
      <table className="w-full min-w-[36rem] border-collapse text-left text-[0.9375rem]">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b-2 border-court text-[0.875rem] whitespace-nowrap text-ink-muted">
            <th scope="col" className="px-4 py-3 font-semibold">
              Chỉ số
            </th>
            <th scope="col" className="px-4 py-3 text-right font-semibold">
              Số lượng
            </th>
            {withRate && (
              <th scope="col" className="px-4 py-3 text-right font-semibold">
                Tỉ lệ
              </th>
            )}
            <th scope="col" className="px-4 py-3 font-semibold">
              Cách đếm
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label} className="border-b border-border last:border-b-0">
              <th scope="row" className="px-4 py-3 align-top font-semibold text-ink">
                {row.label}
              </th>
              <td className="px-4 py-3 text-right align-top font-display text-[1.5rem] leading-none font-bold text-ink tabular-nums">
                {formatCount(row.value)}
              </td>
              {withRate && (
                <td className="px-4 py-3 text-right align-top font-semibold whitespace-nowrap tabular-nums">{row.rate ?? ""}</td>
              )}
              <td className="px-4 py-3 align-top text-[0.875rem] leading-relaxed text-ink-muted">{row.note}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** A part of a whole, as the funnel's rates are shown; nothing over nothing is a dash. */
function share(part: number, whole: number): string {
  return formatRate(whole > 0 ? part / whole : 0, whole);
}

function Version({ children }: { children: ReactNode }) {
  return <p className="text-[0.875rem] text-ink-muted">{children}</p>;
}

/*
 * The pilot's two health readings (plan F10), as the API computes them: attendance per participation,
 * and the path from a search to a join. Tables and numbers only, no charts. Both count every event the
 * API still keeps; the metric version is shown so a reading can be compared with a later one.
 */
export default async function MetricsPage() {
  await requireAdmin("metrics");
  const { attendance, funnel } = await getMetrics();
  const a = attendance.attendance;
  const f = funnel.funnel;

  return (
    <div className="max-w-[60rem] space-y-10">
      <div className="space-y-3">
        <PageTitle>Số liệu</PageTitle>
        <p className="max-w-[60ch] text-base leading-relaxed text-pretty text-ink-muted">
          Tính trên mọi dữ liệu hệ thống còn lưu, không theo khoảng ngày. Tải lại trang để đọc số mới.
        </p>
      </div>

      <AdminSection id="attendance-heading" title="Điểm danh">
        <MetricTable
          caption="Điểm danh"
          withRate
          rows={[
            {
              label: "Dự kiến có mặt",
              value: a.expected,
              note: "Lượt tham gia của các kèo đã diễn ra. Các tỉ lệ bên dưới tính trên số này.",
            },
            { label: "Có mặt", value: a.present, rate: share(a.present, a.expected), note: "Host ghi có mặt." },
            { label: "Vắng", value: a.noShow, rate: share(a.noShow, a.expected), note: "Host ghi vắng." },
            { label: "Chưa ghi", value: a.unresolved, rate: share(a.unresolved, a.expected), note: "Host chưa ghi, hoặc ghi không rõ." },
          ]}
        />
        <Version>Phiên bản cách tính: {attendance.metricVersion}. So sánh hai lần đọc khi cùng phiên bản.</Version>
      </AdminSection>

      <AdminSection id="funnel-heading" title="Từ tìm kiếm tới tham gia">
        <MetricTable
          caption="Từ tìm kiếm tới tham gia"
          withRate
          rows={[
            { label: "Phiên tìm kiếm", value: f.searchSessions, note: "Mỗi lần người chơi tìm kèo." },
            {
              label: "Tìm rồi mở kèo",
              value: f.searchToDetail,
              rate: formatRate(f.searchToDetailRate, f.searchSessions),
              note: "Phiên tìm kiếm có mở trang một kèo trong 30 phút.",
            },
            { label: "Lượt xem kèo đủ 7 ngày", value: f.matureDetailPairs, note: "Người chơi xem một kèo từ 7 ngày trước trở lên." },
            {
              label: "Xem rồi tham gia",
              value: f.detailToJoin,
              rate: formatRate(f.detailToJoinRate, f.matureDetailPairs),
              note: "Trong số đó, người chơi tham gia kèo trong 7 ngày kể từ lần xem đầu.",
            },
          ]}
        />
        <Version>Phiên bản cách tính: {funnel.metricVersion}. So sánh hai lần đọc khi cùng phiên bản.</Version>
      </AdminSection>
    </div>
  );
}
