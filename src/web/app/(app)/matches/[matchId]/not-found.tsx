import { NotFoundPanel } from "@/components/app/not-found-panel";

export default function MatchNotFound() {
  return (
    <NotFoundPanel title="Không tìm thấy kèo" href="/matches" action="Xem các kèo khác">
      Liên kết có thể đã sai, hoặc kèo này chưa được Host đăng.
    </NotFoundPanel>
  );
}
