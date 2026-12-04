import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export default function PlayerNotFound() {
  return (
    <section className="max-w-[40rem] space-y-4">
      <h1 className="font-display text-[2.5rem] leading-none font-bold text-ink">Không tìm thấy người chơi</h1>
      <p className="text-base leading-relaxed text-pretty text-ink-muted">
        Liên kết có thể đã sai, hoặc người chơi này chưa hoàn tất hồ sơ nên chưa có trang công khai.
      </p>
      <Link href="/matches" className={buttonVariants({ variant: "court" })}>
        Về trang tìm kèo
      </Link>
    </section>
  );
}
