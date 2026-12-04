import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/**
 * The one h1 of an app or auth page ("Tìm kèo", "Cài đặt", "Không tìm thấy kèo"): display face,
 * 2.5rem, tight leading (DESIGN.md, Typography). Extra classes cover spacing and wrapping only;
 * ref and tabIndex pass through for pages that move focus to their title.
 */
export function PageTitle({ className, ...props }: ComponentProps<"h1">) {
  return <h1 className={cn("font-display text-[2.5rem] leading-none font-bold text-ink", className)} {...props} />;
}
