"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Bell } from "lucide-react";
import { usePathname } from "next/navigation";
import { NavLink } from "./nav-link";

/** Polling interval for the unread badge (plan F6). */
const POLL_MS = 60_000;

async function fetchUnread(): Promise<number> {
  const response = await fetch("/api/bff/notifications", { cache: "no-store", headers: { accept: "application/json" } });
  if (!response.ok) return 0;
  const body = (await response.json()) as { unread?: number };
  return typeof body.unread === "number" ? body.unread : 0;
}

/**
 * The header bell: a link to /notifications with the unread count. It asks every 60 seconds and
 * again on every page change, so opening a notification (which navigates) clears it at once. The
 * count is in the link's name; the painted badge is decoration for sighted players.
 */
export function NotificationBell({ className }: { className?: string }) {
  const pathname = usePathname();
  const { data: unread = 0 } = useQuery({
    queryKey: ["notifications", "unread", pathname],
    queryFn: fetchUnread,
    refetchInterval: POLL_MS,
    refetchOnWindowFocus: true,
    staleTime: 0,
    placeholderData: keepPreviousData,
  });
  const badge = unread > 9 ? "9+" : String(unread);
  // The name comes from the text, not an aria-label, so it always contains the visible word (WCAG 2.5.3).
  const unreadText = unread > 0 ? `, ${unread > 9 ? "hơn 9" : unread} chưa đọc` : "";
  return (
    <NavLink href="/notifications" className={className}>
      <span className="relative inline-flex lg:mr-1.5">
        <Bell className="size-5" aria-hidden="true" />
        {unread > 0 && (
          <span
            aria-hidden="true"
            className="absolute -top-2 -right-2.5 inline-flex h-[1.125rem] min-w-[1.125rem] items-center justify-center bg-shuttle px-1 text-xs leading-none font-bold text-shuttle-ink tabular-nums"
          >
            {badge}
          </span>
        )}
      </span>
      {/* One text for the name (no stray space before the comma); the visible word is the same "Thông báo". */}
      <span className="sr-only">Thông báo{unreadText}</span>
      <span aria-hidden="true" className="max-lg:hidden">
        Thông báo
      </span>
    </NavLink>
  );
}
