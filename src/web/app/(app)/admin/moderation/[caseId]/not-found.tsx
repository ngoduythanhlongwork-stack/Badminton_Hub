import { NotFoundPanel } from "@/components/app/not-found-panel";

export default function CaseNotFound() {
  return (
    <NotFoundPanel title="Không tìm thấy báo cáo" href="/admin/moderation" action="Về hàng đợi báo cáo">
      Liên kết có thể đã sai. Mở báo cáo từ hàng đợi Báo cáo vi phạm.
    </NotFoundPanel>
  );
}
