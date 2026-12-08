import type { components } from "@/lib/api/schema";

type Me = components["schemas"]["Me"];

/*
 * What the Admin console shows a signed-in account (plan F10), from GET /me permissions. The API is the
 * authority: these flags only decide which sections exist on screen, and an account without any of them
 * gets 404 on /admin/*, so the console's existence is not revealed. Only GLOBAL grants count: the console
 * has no per-venue view yet (assigned venue managers are a later slice).
 */

export type AdminSection = "organizers" | "moderation" | "venues" | "metrics";

/** The permission each section needs. Accounts and metrics share the account-management grant with moderation, as in the API. */
const SECTION_PERMISSION: Record<AdminSection, string> = {
  organizers: "identity.organizer.review",
  moderation: "identity.account.manage",
  venues: "venues.manage.global",
  metrics: "identity.account.manage",
};

export type AdminAccess = {
  sections: ReadonlySet<AdminSection>;
  /** Can open an account page and change its state (identity.account.manage, which GET /admin/accounts needs). */
  manageAccounts: boolean;
  /** Can approve, reject or revoke organizers (identity.organizer.review). */
  reviewOrganizers: boolean;
};

function holds(me: Me, permission: string): boolean {
  return me.permissions.some((grant) => grant.permission === permission && grant.scopeType === "GLOBAL");
}

/** null when the account has no admin permission at all: such a visitor gets 404 on every admin page. */
export function adminAccess(me: Me | null): AdminAccess | null {
  if (!me || me.account.state !== "ACTIVE") return null;
  const sections = new Set((Object.keys(SECTION_PERMISSION) as AdminSection[]).filter((section) => holds(me, SECTION_PERMISSION[section])));
  if (sections.size === 0) return null;
  const manageAccounts = holds(me, "identity.account.manage");
  const reviewOrganizers = holds(me, "identity.organizer.review");
  return { sections, manageAccounts, reviewOrganizers };
}
