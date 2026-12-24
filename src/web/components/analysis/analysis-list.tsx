"use client";

import { ArrowRight, Plus } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { MascotPanel } from "@/components/app/mascot-panel";
import { FormAlert } from "@/components/form/form-message";
import { buttonVariants } from "@/components/ui/button";
import { clock, type Analysis } from "@/lib/analysis/analysis";
import { listAnalyses } from "@/lib/analysis/store";
import { FORMAT_LABEL, madeOn } from "./labels";

/** The clips this account analysed in this browser, newest first. */
export function AnalysisList({ owner }: { owner: string }) {
  const [analyses, setAnalyses] = useState<Analysis[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let current = true;
    listAnalyses(owner).then(
      (found) => current && setAnalyses(found),
      () => current && setFailed(true),
    );
    return () => {
      current = false;
    };
  }, [owner]);

  if (failed) {
    return (
      <FormAlert>
        Trình duyệt không mở được nơi lưu kết quả phân tích. Thử tải lại trang; nếu đang ở chế độ ẩn danh thì mở bằng cửa sổ thường.
      </FormAlert>
    );
  }
  if (analyses === null) return <p className="text-[0.9375rem] text-ink-muted">Đang mở danh sách…</p>;

  if (analyses.length === 0) {
    return (
      <MascotPanel pose="wave" data-testid="analysis-empty">
        <p className="font-display text-[1.5rem] leading-tight font-bold text-ink">Chưa có video nào được phân tích</p>
        <p className="mt-2 max-w-[36rem] text-[0.9375rem] leading-relaxed text-pretty text-ink-muted">
          Chọn một video quay trận từ phía sau sân. Bạn đánh dấu bốn góc sân, phần còn lại máy tự đọc.
        </p>
        <div className="mt-4">
          <Link href="/profile/analysis/new" className={buttonVariants({ variant: "primary" })}>
            <Plus aria-hidden="true" />
            Phân tích video
          </Link>
        </div>
      </MascotPanel>
    );
  }

  return (
    <div className="space-y-5">
      <Link href="/profile/analysis/new" className={buttonVariants({ variant: "primary" })}>
        <Plus aria-hidden="true" />
        Phân tích video mới
      </Link>
      <ul className="border border-border bg-card">
        {analyses.map((analysis) => (
          <li key={analysis.id} className="border-b border-border last:border-b-0">
            <Link
              href={`/profile/analysis/${analysis.id}`}
              className="flex min-h-16 items-center gap-4 px-4 py-3 transition-colors hover:bg-floor sm:px-5"
            >
              <span className="min-w-0 flex-1">
                <span className="block font-semibold [overflow-wrap:anywhere] text-ink">{analysis.title}</span>
                <span className="block text-sm text-ink-muted">
                  {FORMAT_LABEL[analysis.format]} · đã đọc {clock(analysis.duration)} · {madeOn(analysis.createdAt)}
                </span>
              </span>
              <ArrowRight className="size-5 shrink-0 text-ink-muted" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
