import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import type { OwnerProfile } from "@/lib/players/profile";
import { cn } from "@/lib/utils";

/**
 * For a signed-in player without a finished profile. Browsing stays open (plan F4); joining and
 * hosting need the profile, so say so before they try. `next` brings them back afterwards.
 */
export function OnboardingPrompt({ profile, next, className }: { profile: OwnerProfile; next?: string; className?: string }) {
  const started = profile.status === "IN_PROGRESS";
  const href = next ? `/onboarding?next=${encodeURIComponent(next)}` : "/onboarding";
  return (
    <div
      className={cn(
        "flex flex-col gap-4 border-2 border-court bg-card p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5",
        className,
      )}
    >
      <div className="min-w-0 space-y-1">
        <p className="font-semibold text-ink">{started ? "Hồ sơ của bạn còn dang dở" : "Bạn chưa có hồ sơ người chơi"}</p>
        <p className="text-[0.9375rem] leading-relaxed text-ink-muted">
          Cần hồ sơ để tham gia hoặc tổ chức kèo, và để gợi ý kèo hợp trình độ, giờ chơi, khu vực của bạn. Mất khoảng 2 phút.
        </p>
      </div>
      <Link href={href} className={cn(buttonVariants({ variant: "court" }), "shrink-0")}>
        {started ? "Tiếp tục tạo hồ sơ" : "Tạo hồ sơ"}
        <ArrowRight aria-hidden="true" />
      </Link>
    </div>
  );
}
