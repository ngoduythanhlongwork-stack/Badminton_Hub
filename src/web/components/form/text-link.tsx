import Link from "next/link";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/**
 * A standalone text link on the floor (footer lines, "Quên mật khẩu?"). At least 24px tall so a
 * thumb can hit it (WCAG 2.2 target size); links inside a sentence keep their natural height.
 */
export function TextLink({ className, ...props }: ComponentProps<typeof Link>) {
  return (
    <Link
      className={cn(
        "inline-flex min-h-6 items-center font-semibold text-court underline underline-offset-4 hover:text-court-deep",
        className,
      )}
      {...props}
    />
  );
}
