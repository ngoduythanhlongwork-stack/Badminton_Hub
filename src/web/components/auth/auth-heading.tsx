import type { ReactNode } from "react";
import { PageTitle } from "@/components/app/page-title";

/** Every auth screen opens the same way: one h1 in the marking face, one line of reading text. */
export function AuthHeading({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="mb-8 space-y-3">
      <PageTitle>{title}</PageTitle>
      {children && <p className="text-base leading-relaxed text-ink-muted">{children}</p>}
    </div>
  );
}
