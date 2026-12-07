import { NextResponse } from "next/server";
import { ApiError } from "@/lib/api/errors";
import { unreadCount } from "@/lib/notifications/data";
import { isLiveSession } from "@/lib/session/options";
import { getSession } from "@/lib/session/session";

/*
 * The header bell's unread count (plan F6), polled by the browser every 60 seconds. proxy.ts does
 * not redirect /api/ routes, so the session is checked here: a guest gets 401, never someone's count.
 */
export async function GET() {
  if (!isLiveSession(await getSession())) {
    return NextResponse.json({ error: { code: "authentication_required" } }, { status: 401, headers: { "cache-control": "no-store" } });
  }
  try {
    return NextResponse.json({ unread: await unreadCount() }, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    if (error instanceof ApiError && error.status < 500) {
      return NextResponse.json({ error: { code: error.code } }, { status: error.status, headers: { "cache-control": "no-store" } });
    }
    console.error("Unread count failed", error);
    return NextResponse.json({ error: { code: "internal_error" } }, { status: 502, headers: { "cache-control": "no-store" } });
  }
}
