import { CalendarDays, Search, Settings, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { redirect, unstable_rethrow } from "next/navigation";
import type { ReactNode } from "react";
import { NavLink } from "@/components/app/nav-link";
import { NotificationBell } from "@/components/app/notification-bell";
import { QueryProvider } from "@/components/app/query-provider";
import { ShuttleMark, Wordmark } from "@/components/landing/shuttle-mark";
import { PlayerAvatar } from "@/components/players/player-summary";
import { adminAccess } from "@/lib/admin/access";
import { getMe, getOwnProfile } from "@/lib/players/current";
import { isRevokedSession, SESSION_ENDED_PATH } from "@/lib/session/revoked";
import { getSession } from "@/lib/session/session";

type Account = { name: string; avatarName: string | null; avatar: string | null; admin: boolean };

/**
 * Who is signed in: the display name once the profile has one, else the email, and whether the Admin
 * console is theirs (F10). A failing API shows the guest frame, not an error page; a session the API has
 * ended (a suspended account) is signed out here, on the next page the player opens.
 */
async function currentAccount(): Promise<Account | null> {
  try {
    const [me, profile] = await Promise.all([getMe(), getOwnProfile()]);
    if (!me) return null;
    return {
      name: profile?.displayName ?? me.account.email,
      avatarName: profile?.displayName ?? null,
      avatar: profile?.avatarUrl ?? null,
      admin: adminAccess(me) !== null,
    };
  } catch (error) {
    // Next signals dynamic rendering by throwing; that must reach Next, not this fallback.
    unstable_rethrow(error);
    if (isRevokedSession(error, await getSession())) redirect(SESSION_ENDED_PATH);
    console.warn("Could not load the signed-in account for the app frame", error);
    return null;
  }
}

const HEADER_LINK =
  "inline-flex min-h-11 items-center gap-2 px-2 text-[0.9375rem] font-semibold whitespace-nowrap underline-offset-4 hover:underline";

/*
 * The app frame: the court band with the wordmark, "Tìm kèo", "Hoạt động", the notification bell
 * (F6), who is signed in (to their profile), "Quản trị" for admins (F10) and settings, where logout lives. Signed in, the
 * wordmark leads back into the app, not to the marketing page. Below 1024px the links keep their
 * icons and say their names to screen readers only, and below 640px the wordmark is the shuttle
 * alone, so five 44px targets fit the band at 360px.
 */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const account = await currentAccount();
  return (
    <QueryProvider>
      <div className="min-h-dvh">
        <header className="bg-court text-court-ink [--focus:var(--shuttle)]">
          <div className="mx-auto flex max-w-[84rem] items-center justify-between gap-3 px-4 py-2 sm:px-8">
            <Link
              href={account ? "/matches" : "/"}
              aria-label={account ? "Badminton Hub, tìm kèo" : "Badminton Hub, trang chủ"}
              className="shrink-0"
            >
              <ShuttleMark className="size-8 sm:hidden" />
              <Wordmark className="text-2xl whitespace-nowrap max-sm:hidden" />
            </Link>
            {account ? (
              <nav aria-label="Ứng dụng" className="flex min-w-0 items-center gap-1 sm:gap-3">
                <NavLink href="/matches" className={`${HEADER_LINK} min-w-11 shrink-0 justify-center`}>
                  <Search className="size-5" aria-hidden="true" />
                  <span className="max-lg:sr-only">Tìm kèo</span>
                </NavLink>
                <NavLink href="/activity" className={`${HEADER_LINK} min-w-11 shrink-0 justify-center`}>
                  <CalendarDays className="size-5" aria-hidden="true" />
                  <span className="max-lg:sr-only">Hoạt động</span>
                </NavLink>
                <NotificationBell className={`${HEADER_LINK} min-w-11 shrink-0 justify-center`} />
                {/* Named by its own text, not aria-label: the visible initials would not match a label (WCAG 2.5.3). */}
                <NavLink href="/profile" className={`${HEADER_LINK} min-w-0`}>
                  <PlayerAvatar name={account.avatarName} avatar={account.avatar} size="sm" className="bg-court-ink text-court" />
                  <span aria-hidden="true" className="max-w-[14rem] min-w-0 truncate max-lg:hidden" title={account.name}>
                    {account.name}
                  </span>
                  <span className="sr-only">{`${account.name}, hồ sơ của bạn`}</span>
                </NavLink>
                {account.admin && (
                  <NavLink href="/admin" className={`${HEADER_LINK} min-w-11 shrink-0 justify-center`}>
                    <ShieldCheck className="size-5" aria-hidden="true" />
                    <span className="max-lg:sr-only">Quản trị</span>
                  </NavLink>
                )}
                <NavLink href="/settings" className={`${HEADER_LINK} min-w-11 shrink-0 justify-center`}>
                  <Settings className="size-5" aria-hidden="true" />
                  <span className="max-lg:sr-only">Cài đặt</span>
                </NavLink>
              </nav>
            ) : (
              <Link href="/login" className={HEADER_LINK}>
                Đăng nhập
              </Link>
            )}
          </div>
        </header>
        <main className="mx-auto max-w-[84rem] px-4 py-10 sm:px-8">{children}</main>
      </div>
    </QueryProvider>
  );
}
