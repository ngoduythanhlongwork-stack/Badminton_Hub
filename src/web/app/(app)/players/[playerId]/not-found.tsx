import { NotFoundPanel } from "@/components/app/not-found-panel";

export default function PlayerNotFound() {
  return (
    <NotFoundPanel title="Không tìm thấy người chơi" href="/matches" action="Về trang tìm kèo">
      Liên kết có thể đã sai, hoặc người chơi này chưa hoàn tất hồ sơ nên chưa có trang công khai.
    </NotFoundPanel>
  );
}
