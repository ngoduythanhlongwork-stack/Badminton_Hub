import { LogOut } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Wordmark } from "@/components/landing/shuttle-mark";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api/client";
import { isLiveSession } from "@/lib/session/options";
import { getSession } from "@/lib/session/session";
import { logout } from "./actions";

/** The signed-in account's email, or null for a guest. A failing /me shows the guest frame rather than an error page. */
async function currentEmail(): Promise<string | null> {
  if (!isLiveSession(await getSession())) return null;
  try {
    const { data } = await (await api()).GET("/api/v1/me");
    return data?.account.email ?? null;
  } catch (error) {
    console.warn("Could not load the signed-in account for the app frame", error);
    return null;
  }
}

/*
 * The app frame (F3 minimum): the court band with the wordmark, who is signed in, and the way out.
 * F5 and later add navigation (bottom bar on mobile, top on desktop).
 */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const email = await currentEmail();
  return (
    <div className="min-h-dvh">
      <header className="bg-court text-court-ink [--focus:var(--shuttle)]">
        <div className="mx-auto flex max-w-[84rem] items-center justify-between gap-3 px-4 py-2.5 sm:px-8">
          <Link href="/" aria-label="Badminton Hub, trang chủ" className="shrink-0">
            <Wordmark className="text-xl whitespace-nowrap sm:text-2xl" />
          </Link>
          {email ? (
            <div className="flex min-w-0 items-center gap-3">
              <span className="min-w-0 truncate text-[0.9375rem] font-semibold max-sm:sr-only" title={email}>
                {email}
              </span>
              <form action={logout} className="shrink-0">
                <Button type="submit" variant="outline-court" size="sm">
                  <LogOut className="size-5" aria-hidden="true" />
                  Đăng xuất
                </Button>
              </form>
            </div>
          ) : (
            <Link href="/login" className="px-3 py-2 text-[0.9375rem] font-semibold whitespace-nowrap underline-offset-4 hover:underline">
              Đăng nhập
            </Link>
          )}
        </div>
      </header>
      <main className="mx-auto max-w-[84rem] px-4 py-10 sm:px-8">{children}</main>
    </div>
  );
}
