import "server-only";
import { notFound } from "next/navigation";
import { getMe } from "@/lib/players/current";
import { adminAccess, type AdminAccess, type AdminSection } from "./access";

/**
 * The guard of every admin page (plan F10): 404 for anyone without the permission, so a regular account
 * cannot tell the console exists. getMe is cached per request, so the frame and the page share one call.
 */
export async function requireAdmin(section?: AdminSection): Promise<AdminAccess> {
  const access = adminAccess(await getMe());
  if (!access || (section && !access.sections.has(section))) notFound();
  return access;
}

/** For account pages: GET /admin/accounts needs identity.account.manage. */
export async function requireAccountAccess(): Promise<AdminAccess> {
  const access = adminAccess(await getMe());
  if (!access?.manageAccounts) notFound();
  return access;
}
