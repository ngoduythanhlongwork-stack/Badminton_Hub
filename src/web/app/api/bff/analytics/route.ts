import { NextResponse, type NextRequest } from "next/server";
import { parseViewEvent } from "@/lib/analytics/events";
import { track } from "@/lib/analytics/track";
import { isLiveSession } from "@/lib/session/options";
import { getSession } from "@/lib/session/session";

const NO_STORE = { "cache-control": "no-store" };

/*
 * A view of the match list or of a match, reported by the browser (plan F11). A route handler, not a
 * Server Action: the search-session cookie it writes would make a Server Action re-render the page it
 * was sent from. Only the two views are accepted; joins and every outcome are recorded elsewhere.
 * proxy.ts does not redirect /api/ routes, so the session is checked here. Requiring JSON keeps a
 * cross-site form from posting here without a preflight, and the session cookie is SameSite=Lax.
 */
export async function POST(request: NextRequest) {
  if (!isLiveSession(await getSession())) {
    return NextResponse.json({ error: { code: "authentication_required" } }, { status: 401, headers: NO_STORE });
  }
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    return NextResponse.json({ error: { code: "validation_failed" } }, { status: 415, headers: NO_STORE });
  }
  const event = parseViewEvent(await request.json().catch(() => null));
  if (!event) return NextResponse.json({ error: { code: "validation_failed" } }, { status: 400, headers: NO_STORE });
  // The page ignores the answer; it is told honestly anyway, so a broken chain shows in tests and logs.
  if (!(await track(event))) return NextResponse.json({ error: { code: "not_recorded" } }, { status: 502, headers: NO_STORE });
  return new NextResponse(null, { status: 204, headers: NO_STORE });
}
