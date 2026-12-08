import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
import { Mascot, type MascotPose } from "./mascot";

/**
 * A white panel with Tách beside its words: the empty pages ("wave") and the waits ("wait"). Tách
 * stacks above the words on a phone and sits to their left from 640px; the words keep their own markup.
 * A null pose keeps the panel without Tách (the end of a list is not an empty page).
 */
export function MascotPanel({ pose, className, children, ...rest }: { pose: MascotPose | null } & ComponentProps<"div">) {
  return (
    <div
      className={cn("flex flex-col gap-4 border border-border bg-card p-5 sm:flex-row sm:items-start sm:gap-6 sm:p-6", className)}
      {...rest}
    >
      {pose && <Mascot pose={pose} />}
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
