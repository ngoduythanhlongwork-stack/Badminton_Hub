import { Search, Settings } from "lucide-react";
import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import type { ReactNode } from "react";
import { NavLink } from "@/components/app/nav-link";
import { QueryProvider } from "@/components/app/query-provider";
import { Wordmark } from "@/components/landing/shuttle-mark";
import { PlayerAvatar } from "@/components/players/player-summary";
import { getMe, getOwnProfile } from "@/lib/players/current";

type Account = { name: string; avatarName: string | null };

/** Who is signed in: the display name once the profile has one, else the email. A failing API shows the guest frame, not an error page. */
async function currentAccount(): Promise<Account | null> {
  try {
    const [me, profile] = await Promise.all([getMe(), getOwnProfile()]);
    if (!me) return null;
    return { name: profile?.displayName ?? me.account.email, avatarName: profile?.displayName ?? null };
  } catch (error) {
    // Next signals dynamic rendering by throwing; that must reach Next, not this fallback.
    unstable_rethrow(error);
    console.warn("Could not load the signed-in account for the app frame", error);
    return null;
  }
}

const HEADER_LINK =
  "inline-flex min-h-11 items-center gap-2 px-2 text-[0.9375rem] font-semibold whitespace-nowrap underline-offset-4 hover:underline";

/*
 * The app frame (F4 minimum): the court band with the wordmark, "Tìm kèo", who is signed in (to
 * their profile) and settings, where logout lives. Signed in, the wordmark leads back into the app,
 * not to the marketing page. Below 640px the links keep their icons and say their names to screen
 * readers only, so the band fits 360px. F5 and later add the rest of the navigation.
 */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const account = await currentAccount();
  return (
    <div className="min-h-dvh">
      <header className="bg-court text-court-ink [--focus:var(--shuttle)]">
        <div className="mx-auto flex max-w-[84rem] items-center justify-between gap-3 px-4 py-2 sm:px-8">
          <Link
            href={account ? "/matches" : "/"}
            aria-label={account ? "Badminton Hub, tìm kèo" : "Badminton Hub, trang chủ"}
            className="shrink-0"
          >
            <Wordmark className="text-xl whitespace-nowrap sm:text-2xl" />
          </Link>
          {account ? (
            <nav aria-label="Ứng dụng" className="flex min-w-0 items-center gap-1 sm:gap-3">
              <NavLink href="/matches" className={`${HEADER_LINK} min-w-11 shrink-0 justify-center`}>
                <Search className="size-5" aria-hidden="true" />
                <span className="max-sm:sr-only">Tìm kèo</span>
              </NavLink>
              {/* Named by its own text, not aria-label: the visible initials would not match a label (WCAG 2.5.3). */}
              <NavLink href="/profile" className={`${HEADER_LINK} min-w-0`}>
                <PlayerAvatar name={account.avatarName} size="sm" className="bg-court-ink text-court" />
                <span aria-hidden="true" className="max-w-[18rem] min-w-0 truncate max-sm:hidden" title={account.name}>
                  {account.name}
                </span>
                <span className="sr-only">{`${account.name}, hồ sơ của bạn`}</span>
              </NavLink>
              <NavLink href="/settings" className={`${HEADER_LINK} min-w-11 shrink-0 justify-center`}>
                <Settings className="size-5" aria-hidden="true" />
                <span className="max-sm:sr-only">Cài đặt</span>
              </NavLink>
            </nav>
          ) : (
            <Link href="/login" className={HEADER_LINK}>
              Đăng nhập
            </Link>
          )}
        </div>
      </header>
      <main className="mx-auto max-w-[84rem] px-4 py-10 sm:px-8">
        <QueryProvider>{children}</QueryProvider>
      </main>
    </div>
  );
}
