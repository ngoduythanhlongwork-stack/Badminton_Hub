"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { Mascot } from "@/components/app/mascot";
import { FormStatus } from "@/components/form/form-message";

/*
 * The result of a command that redirected back to the page (plan F7). The page arrives with the
 * notice already in it, which screen readers do not announce as a status change, and the button that
 * was pressed may be gone (its row moved). So the notice takes focus once it is shown: keyboard and
 * screen reader users land on what happened, as after a join (F6). The page keys it per command, so
 * the same notice twice in a row is still a new one.
 *
 * `cheer` is for the few results worth a moment (spec "Sân đang chơi" #3): a match published, a
 * player accepted. Tách hops once beside the words; never for money, a refusal, a removal or a
 * cancellation.
 */
export function DoneNotice({ children, cheer = false }: { children: ReactNode; cheer?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <FormStatus
      ref={ref}
      className="scroll-mt-24 focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
    >
      {cheer ? (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
          <div className="min-w-0 space-y-2">{children}</div>
          <Mascot pose="cheer" size={72} animate />
        </div>
      ) : (
        children
      )}
    </FormStatus>
  );
}
