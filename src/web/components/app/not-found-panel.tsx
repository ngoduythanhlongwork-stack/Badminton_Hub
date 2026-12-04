import Link from "next/link";
import type { ReactNode } from "react";
import { buttonVariants } from "@/components/ui/button";
import { PageTitle } from "./page-title";

/**
 * A not-found page inside the app frame: what is missing, the likely reason, and one way back.
 * Used by every `[id]` route's not-found.tsx.
 */
export function NotFoundPanel({ title, children, href, action }: { title: string; children: ReactNode; href: string; action: string }) {
  return (
    <section className="max-w-[40rem] space-y-4">
      <PageTitle>{title}</PageTitle>
      <p className="text-base leading-relaxed text-pretty text-ink-muted">{children}</p>
      <Link href={href} className={buttonVariants({ variant: "court" })}>
        {action}
      </Link>
    </section>
  );
}
