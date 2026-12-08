"use client";

import { ClipboardList, Flag, LayoutList, MapPin, Table2, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { AdminSection } from "@/lib/admin/access";
import { cn } from "@/lib/utils";

const LINKS: { href: string; label: string; icon: LucideIcon; section?: AdminSection }[] = [
  { href: "/admin", label: "Tổng quan", icon: LayoutList },
  { href: "/admin/organizers", label: "Đơn tổ chức kèo", icon: ClipboardList, section: "organizers" },
  { href: "/admin/moderation", label: "Báo cáo vi phạm", icon: Flag, section: "moderation" },
  { href: "/admin/venues", label: "Sân", icon: MapPin, section: "venues" },
  { href: "/admin/metrics", label: "Số liệu", icon: Table2, section: "metrics" },
];

function isCurrent(href: string, pathname: string): boolean {
  if (href === "/admin") return pathname === "/admin";
  // An account is opened from the organizer and moderation queues; it belongs to neither, so nothing is marked.
  return pathname === href || pathname.startsWith(`${href}/`);
}

/*
 * The Admin console's menu (plan F10, "khung riêng, menu trái"): a column of links from 1024px, a row of
 * chips below it that scrolls sideways rather than wrapping, so 768px keeps every section on one line.
 * Only the sections the account's permissions open are listed. The current one is court-filled.
 */
export function AdminNav({ sections }: { sections: AdminSection[] }) {
  const pathname = usePathname();
  const links = LINKS.filter((link) => !link.section || sections.includes(link.section));
  return (
    <nav
      aria-label="Quản trị"
      className="max-lg:-mx-4 max-lg:overflow-x-auto max-lg:px-4 max-lg:pb-1 max-sm:-mx-4 sm:max-lg:-mx-8 sm:max-lg:px-8"
    >
      <ul className="flex gap-1.5 lg:flex-col lg:gap-0 lg:border lg:border-border lg:bg-card">
        {links.map(({ href, label, icon: Icon }) => {
          const current = isCurrent(href, pathname);
          return (
            <li key={href} className="shrink-0 lg:border-b lg:border-border lg:last:border-b-0">
              <Link
                href={href}
                aria-current={current ? "page" : undefined}
                className={cn(
                  "flex min-h-11 items-center gap-2.5 px-3 text-[0.9375rem] font-semibold whitespace-nowrap lg:min-h-12 lg:px-4",
                  current
                    ? "bg-court text-court-ink [--focus:var(--shuttle)]"
                    : "border border-input bg-card text-ink hover:border-ink-muted lg:border-0 lg:hover:bg-floor",
                )}
              >
                <Icon className="size-5 shrink-0" aria-hidden="true" />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
