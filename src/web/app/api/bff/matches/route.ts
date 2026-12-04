import { NextResponse, type NextRequest } from "next/server";
import { ApiError, messageFor } from "@/lib/api/errors";
import { parseFilters } from "@/lib/matches/filters";
import { searchMatches } from "@/lib/matches/data";

/*
 * The next page of the match list for the browser (plan F5): the same filters as /matches plus the
 * API's opaque cursor. Matches are public, so no session is needed; the browser never calls the Go
 * API itself (ADR-021). Errors carry the API's code and the web's Vietnamese copy for it; the
 * API's own English message is logged, not shown.
 */
export async function GET(request: NextRequest) {
  const params = Object.fromEntries(request.nextUrl.searchParams);
  const cursor = params.cursor?.slice(0, 512) || undefined;
  try {
    return NextResponse.json(await searchMatches(parseFilters(params), cursor), { headers: { "cache-control": "no-store" } });
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.status >= 500) console.error("Match search failed", error.requestId, error);
      return NextResponse.json(
        { error: { code: error.code, message: messageFor(error.code) } },
        { status: error.status >= 500 ? 502 : error.status },
      );
    }
    console.error("Match search failed", error);
    return NextResponse.json(
      { error: { code: "internal_error", message: "Chưa tải được thêm kèo. Thử lại sau vài giây." } },
      { status: 502 },
    );
  }
}
