import Link from "next/link";
import type { ReactNode } from "react";
import { CourtLines, Net } from "@/components/landing/court-lines";
import { Wordmark } from "@/components/landing/shuttle-mark";

/*
 * Auth screens are Operate surfaces. The court is structure, never a texture behind the form
 * (DESIGN.md, True Proportions Rule): below lg it is a band carrying the wordmark; from lg it is
 * one half court at true proportions beside the form, the net at its foot. The form always sits
 * on the floor.
 */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <header className="relative bg-court px-4 pt-3.5 pb-5 text-court-ink [--focus:var(--shuttle)] sm:px-8 lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:px-12 lg:py-10">
        <Link href="/" aria-label="Badminton Hub, trang chủ" className="inline-block self-start">
          <Wordmark className="text-xl whitespace-nowrap sm:text-2xl" />
        </Link>
        {/* Below lg the band is the far side of the court: the net runs along its lower edge, the form hangs from it. */}
        <Net orientation="horizontal" className="bottom-0 lg:hidden" />
        <div className="hidden flex-1 items-center justify-center py-10 lg:flex">
          <div className="relative aspect-[610/670] w-full max-w-[24rem]">
            <CourtLines variant="half" />
            {/* The front court, between the short service line and the net: no centre line crosses it. */}
            <p className="absolute inset-x-[10%] top-[74%] bg-court font-display text-[2.25rem] leading-[1.02] font-bold text-balance xl:text-[2.5rem]">
              Muốn đánh cầu — luôn có kèo phù hợp.
            </p>
            <Net orientation="horizontal" className="bottom-0 translate-y-1/2" />
          </div>
        </div>
      </header>
      <main className="px-4 pt-8 pb-16 sm:px-8 sm:pt-12 lg:flex lg:items-center lg:justify-center lg:py-16">
        <div className="mx-auto w-full max-w-[26rem]">{children}</div>
      </main>
    </div>
  );
}
