"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** A header link that knows when the player is on its page (or below it) and says so: aria-current plus a painted underline. */
export function NavLink({ href, className, ...props }: ComponentProps<typeof Link> & { href: string }) {
  const pathname = usePathname();
  const current = pathname === href || pathname.startsWith(`${href}/`);
  return (
    <Link
      href={href}
      aria-current={current ? "page" : undefined}
      // Below 1024px the header links are icons only, so the current one is also filled, not only underlined.
      className={cn(className, "aria-[current=page]:underline aria-[current=page]:decoration-2 max-lg:aria-[current=page]:bg-court-ink/15")}
      {...props}
    />
  );
}
