import { NotFoundPanel } from "@/components/app/not-found-panel";

/** Any page of the app that has no not-found of its own, including the Admin console for an account without access (F10). */
export default function AppNotFound() {
  return (
    <NotFoundPanel title="Không tìm thấy trang" href="/matches" action="Về trang tìm kèo">
      Liên kết có thể đã sai, hoặc trang này không còn nữa.
    </NotFoundPanel>
  );
}
