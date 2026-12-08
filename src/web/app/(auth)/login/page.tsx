import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LoginForm, type LoginNotice } from "@/components/auth/login-form";
import { internalPath, safeNext } from "@/lib/navigation";
import { isLiveSession } from "@/lib/session/options";
import { getSession } from "@/lib/session/session";

export const metadata: Metadata = { title: "Đăng nhập · Badminton Hub" };

type SearchParams = Promise<{ next?: string | string[]; verified?: string; reset?: string; "logged-out"?: string; ended?: string }>;

export default async function LoginPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const next = internalPath(typeof params.next === "string" ? params.next : null);
  // Already signed in: go where the visitor was heading instead of asking again.
  if (isLiveSession(await getSession())) redirect(safeNext(next));
  const notice: LoginNotice | null =
    params.verified === "1"
      ? "verified"
      : params.reset === "1"
        ? "reset"
        : params["logged-out"] === "1"
          ? "logged-out"
          : params.ended === "1"
            ? "ended"
            : null;
  return <LoginForm next={next ?? ""} notice={notice} />;
}
