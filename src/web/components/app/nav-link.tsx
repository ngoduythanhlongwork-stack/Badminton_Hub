"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** The Host's own work on matches (F7): drawing one up, editing, managing. It lives under "Hoạt động" (Tôi tổ chức), not "Tìm kèo". */
const HOST_WORK = /^\/matches\/(new|[^/]+\/(manage|edit))$/;

function isCurrent(href: string, pathname: string): boolean {
  if (HOST_WORK.test(pathname)) return href === "/activity";
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** A header link that knows when the player is on its page (or below it) and says so: aria-current plus a painted underline. */
export function NavLink({ href, className, ...props }: ComponentProps<typeof Link> & { href: string }) {
  const pathname = usePathname();
  const current = isCurrent(href, pathname);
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
