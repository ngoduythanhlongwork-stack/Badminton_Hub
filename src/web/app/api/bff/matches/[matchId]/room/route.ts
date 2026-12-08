import { NextResponse, type NextRequest } from "next/server";
import { ApiError } from "@/lib/api/errors";
import { isLiveSession } from "@/lib/session/options";
import { getSession } from "@/lib/session/session";
import { getRoomPage, namesOf } from "@/lib/trust/data";

const NO_STORE = { "cache-control": "no-store" };

/*
 * The match room for the browser (plan F9): the newest page while the room polls every 5 seconds,
 * or an older page from ?cursor=. The access token stays in the session; the browser gets messages
 * and the display names of their senders, nothing else. proxy.ts does not redirect /api/ routes, so
 * the session is checked here.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ matchId: string }> }) {
  if (!isLiveSession(await getSession())) {
    return NextResponse.json({ error: { code: "authentication_required" } }, { status: 401, headers: NO_STORE });
  }
  const cursor = request.nextUrl.searchParams.get("cursor") ?? undefined;
  try {
    const room = await getRoomPage((await params).matchId, cursor);
    if (room.kind === "closed") return NextResponse.json({ error: { code: "forbidden" } }, { status: 403, headers: NO_STORE });
    if (room.kind === "missing") return NextResponse.json({ error: { code: "not_found" } }, { status: 404, headers: NO_STORE });
    const names = await namesOf(room.page.items.map((message) => message.senderId));
    return NextResponse.json({ ...room.page, names }, { headers: NO_STORE });
  } catch (error) {
    if (error instanceof ApiError && error.status < 500) {
      return NextResponse.json({ error: { code: error.code } }, { status: error.status, headers: NO_STORE });
    }
    console.error("Room read failed", error);
    return NextResponse.json({ error: { code: "internal_error" } }, { status: 502, headers: NO_STORE });
  }
}
