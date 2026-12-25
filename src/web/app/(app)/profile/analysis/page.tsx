import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AnalysisList } from "@/components/analysis/analysis-list";
import { PageTitle } from "@/components/app/page-title";
import { TextLink } from "@/components/form/text-link";
import { getMe } from "@/lib/players/current";

export const metadata: Metadata = { title: "Phân tích video · Badminton Hub" };

/*
 * "Phân tích video" (D-28, experimental): movement analysis of a clip the player films themselves.
 * Everything after sign-in happens in the browser; the server only says whose analyses to show.
 */
export default async function AnalysisPage() {
  const me = await getMe();
  if (!me) redirect("/login?next=%2Fprofile%2Fanalysis");

  return (
    <div className="max-w-[48rem] space-y-6">
      <TextLink href="/profile">
        <ArrowLeft className="mr-1.5 size-4" aria-hidden="true" />
        Hồ sơ của bạn
      </TextLink>
      <PageTitle>Phân tích video</PageTitle>
      <div className="max-w-[40rem] space-y-3 text-[0.9375rem] leading-relaxed text-ink">
        <p>
          Chọn một video quay trận của bạn để xem từng người di chuyển thế nào trên sân mô phỏng: quãng đường, tốc độ, vùng hay đứng và nhận
          xét cho từng người.
        </p>
        <p className="text-ink-muted">
          Đây là bản thử nghiệm: máy chỉ đọc vị trí người chơi, chưa đọc đường cầu và cú đánh. Video được xử lý ngay trên máy của bạn, không
          tải lên máy chủ, và kết quả chỉ lưu trong trình duyệt này.
        </p>
      </div>
      <AnalysisList owner={me.account.id} />
    </div>
  );
}
