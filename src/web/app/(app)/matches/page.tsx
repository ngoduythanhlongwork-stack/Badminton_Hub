import type { Metadata } from "next";

export const metadata: Metadata = { title: "Tìm kèo · Badminton Hub" };

/*
 * Temporary until F5 (match discovery) replaces it: login lands here (plan F3), so the route must
 * exist. It says plainly what is coming instead of showing invented matches.
 */
export default function MatchesPage() {
  return (
    <section className="max-w-[40rem] space-y-4">
      <h1 className="font-display text-[2.5rem] leading-none font-bold text-ink">Tìm kèo</h1>
      <p className="text-lg leading-relaxed text-ink-muted">
        Danh sách kèo đang được hoàn thiện. Khi xong, đây là nơi bạn lọc kèo theo trình độ, khu vực và giờ chơi, và xem vì sao mỗi kèo
        hợp với bạn.
      </p>
    </section>
  );
}
