import { NotFoundPanel } from "@/components/app/not-found-panel";

export default function AdminVenueNotFound() {
  return (
    <NotFoundPanel title="Không tìm thấy sân" href="/admin/venues" action="Về danh sách sân">
      Liên kết có thể đã sai. Mở sân từ danh sách Sân trong Quản trị.
    </NotFoundPanel>
  );
}
