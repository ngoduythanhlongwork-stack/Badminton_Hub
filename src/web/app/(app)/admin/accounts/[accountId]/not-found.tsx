import { NotFoundPanel } from "@/components/app/not-found-panel";

export default function AccountNotFound() {
  return (
    <NotFoundPanel title="Không tìm thấy tài khoản" href="/admin/organizers" action="Về Đơn tổ chức kèo">
      Liên kết có thể đã sai. Tài khoản được mở từ hàng đợi đơn Host hoặc từ một báo cáo vi phạm.
    </NotFoundPanel>
  );
}
