"use server";

import { redirect } from "next/navigation";
import { api } from "@/lib/api/client";
import { getSession } from "@/lib/session/session";

/**
 * Ends the session on the API (revokes the refresh token) and clears the cookie. The cookie goes
 * even if the API call fails, so the visitor is signed out on this device whatever happens.
 */
export async function logout(): Promise<void> {
  const session = await getSession();
  if (session.accessToken) {
    try {
      const { response } = await (await api()).POST("/api/v1/auth/logout");
      if (!response.ok) console.warn("Logout was not confirmed by the API", { status: response.status });
    } catch (error) {
      console.warn("Logout could not reach the API", error);
    }
  }
  session.destroy();
  redirect("/login?logged-out=1");
}
