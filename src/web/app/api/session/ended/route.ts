import { redirect } from "next/navigation";
import { api } from "@/lib/api/client";
import { ApiError, unwrap } from "@/lib/api/errors";
import { isLiveSession } from "@/lib/session/options";
import { getSession } from "@/lib/session/session";

/*
 * Ends a session the API has already ended (plan F10): a suspended account, or one whose sessions an
 * admin revoked. Pages cannot clear the cookie, so the app frame sends the visitor here. This route asks
 * the API again before clearing anything, so a link to it cannot sign anyone out: a token the API still
 * accepts, or an API that is down, sends the visitor back to the app signed in.
 */
export async function GET() {
  const session = await getSession();
  if (isLiveSession(session)) {
    if (!(await apiRefusesToken())) redirect("/matches");
    session.destroy();
  }
  redirect("/login?ended=1");
}

/** True only when the API answers 401 to the session's own token; any other failure keeps the visitor signed in. */
async function apiRefusesToken(): Promise<boolean> {
  try {
    unwrap(await (await api()).GET("/api/v1/me"));
    return false;
  } catch (error) {
    if (!(error instanceof ApiError && error.status === 401)) console.warn("Could not confirm an ended session", error);
    return error instanceof ApiError && error.status === 401;
  }
}
