import { NotFoundPanel } from "@/components/app/not-found-panel";

export default function VenueNotFound() {
  return (
    <NotFoundPanel title="Không tìm thấy sân" href="/venues" action="Xem các sân khác">
      Liên kết có thể đã sai, hoặc sân này không còn hiển thị.
    </NotFoundPanel>
  );
}
