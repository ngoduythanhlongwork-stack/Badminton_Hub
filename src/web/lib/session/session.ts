import "server-only";
import { getIronSession, type IronSession } from "iron-session";
import { cookies } from "next/headers";
import { sessionOptions, type SessionData } from "./options";

export type { SessionData } from "./options";

/** The current visitor's session. Server Components may read it; only Server Actions and route handlers may save it. */
export async function getSession(): Promise<IronSession<SessionData>> {
  return getIronSession<SessionData>(await cookies(), sessionOptions());
}
