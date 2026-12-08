import { appealCase } from "@/app/(app)/reports/actions";
import { CommandPanel } from "@/components/admin/command-panel";

/** The appeal of one case, in the same inline shell as the admin's commands. */
export function AppealPanel({ caseId }: { caseId: string }) {
  return (
    <CommandPanel
      label="Kháng nghị quyết định"
      heading="Kháng nghị quyết định này?"
      confirm="Gửi kháng nghị"
      pending="Đang gửi kháng nghị…"
      action={appealCase}
      fields={{ caseId }}
      reason={{
        name: "reason",
        label: "Lý do kháng nghị",
        hint: "Admin đọc lý do này khi xem lại. Nêu điều quyết định chưa tính tới.",
        missing: "Viết lý do kháng nghị để Admin xem lại.",
      }}
    >
      <p className="text-[0.9375rem] leading-relaxed text-pretty text-ink-muted">
        Báo cáo quay lại hàng đợi để Admin xem lại, và không kháng nghị thêm lần nào nữa được.
      </p>
    </CommandPanel>
  );
}
