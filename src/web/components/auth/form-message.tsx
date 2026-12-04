import { CircleAlert, CircleCheck } from "lucide-react";
import type { ReactNode, Ref } from "react";
import { cn } from "@/lib/utils";

/*
 * Form-level feedback. A full 2px border plus an icon and words, never colour alone and never a
 * one-sided bar. The alert takes focus after a failed submit (tabIndex -1) so keyboard and screen
 * reader users land on what went wrong.
 */

export function FormAlert({ children, ref, className }: { children: ReactNode; ref?: Ref<HTMLDivElement>; className?: string }) {
  return (
    <div
      ref={ref}
      role="alert"
      tabIndex={-1}
      className={cn("flex gap-3 border-2 border-destructive bg-card p-4 text-[0.9375rem] leading-relaxed text-ink", className)}
    >
      <CircleAlert className="mt-0.5 size-5 shrink-0 text-destructive" aria-hidden="true" />
      <div className="min-w-0 space-y-2">{children}</div>
    </div>
  );
}

export function FormStatus({ children, ref, className }: { children: ReactNode; ref?: Ref<HTMLDivElement>; className?: string }) {
  return (
    <div ref={ref} role="status" tabIndex={-1} className={cn("flex gap-3 border-2 border-court bg-card p-4 text-[0.9375rem] leading-relaxed text-ink", className)}>
      <CircleCheck className="mt-0.5 size-5 shrink-0 text-court" aria-hidden="true" />
      <div className="min-w-0 space-y-2">{children}</div>
    </div>
  );
}
