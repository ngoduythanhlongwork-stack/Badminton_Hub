import "server-only";
import { unstable_rethrow } from "next/navigation";
import { cache } from "react";
import { api } from "@/lib/api/client";
import { ApiError, unwrap } from "@/lib/api/errors";
import type { components } from "@/lib/api/schema";
import { isUuid } from "@/lib/ids";
import { getPublicPlayer } from "@/lib/players/current";
import type { ApplicationStatus, CaseStatus, VenueStatus } from "./labels";

/*
 * Reads for the Admin console (plan F10), always with the admin's own token: the API checks the
 * permission on every call, the pages only decide what to show. A malformed or unknown id reads as
 * null, so the page can say "not found" instead of failing.
 */

type Schemas = components["schemas"];
export type OrganizerApplication = Schemas["OrganizerApplication"];
export type ModerationCase = Schemas["ModerationCase"];
export type CaseDetail = Schemas["ModerationCaseDetail"];
export type CaseSubject = Schemas["CaseSubject"];
export type AdminAccount = Schemas["AdminAccount"];
export type AdminVenue = Schemas["AdminVenue"];
export type AttendanceMetrics = Schemas["AttendanceMetrics"];
export type FunnelMetrics = Schemas["FunnelMetrics"];
export type MyModerationCase = Schemas["MyModerationCase"];

export type Page<T> = { items: T[]; nextCursor: string };

/** One page of a queue. A cursor the API rejects (edited by hand, too old) restarts from the first page. */
async function firstOrNext<T>(read: (cursor: string | undefined) => Promise<Page<T>>, cursor: string | undefined): Promise<Page<T>> {
  try {
    return await read(cursor || undefined);
  } catch (error) {
    if (cursor && error instanceof ApiError && error.status === 400) return read(undefined);
    throw error;
  }
}

/** null for a malformed id or one the API does not know (400/404). */
async function orNull<T>(read: () => Promise<T>): Promise<T | null> {
  try {
    return await read();
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 400)) return null;
    throw error;
  }
}

export async function listApplications(status: ApplicationStatus | "", cursor?: string): Promise<Page<OrganizerApplication>> {
  const client = await api();
  return firstOrNext(
    async (after) =>
      unwrap(
        await client.GET("/api/v1/admin/organizer-applications", {
          params: { query: { ...(status ? { status } : {}), ...(after ? { cursor: after } : {}) } },
        }),
      ),
    cursor,
  );
}

export async function listCases(status: CaseStatus | "", cursor?: string): Promise<Page<ModerationCase>> {
  const client = await api();
  return firstOrNext(
    async (after) =>
      unwrap(
        await client.GET("/api/v1/admin/moderation/cases", {
          params: { query: { ...(status ? { status } : {}), ...(after ? { cursor: after } : {}) } },
        }),
      ),
    cursor,
  );
}

export async function listAdminVenues(status: VenueStatus | "", cursor?: string): Promise<Page<Schemas["Venue"]>> {
  const client = await api();
  return firstOrNext(
    async (after) =>
      unwrap(
        await client.GET("/api/v1/admin/venues", {
          params: { query: { ...(status ? { status } : {}), ...(after ? { cursor: after } : {}) } },
        }),
      ),
    cursor,
  );
}

export const getCase = cache(async (caseId: string): Promise<CaseDetail | null> => {
  if (!isUuid(caseId)) return null;
  const client = await api();
  return orNull(async () => unwrap(await client.GET("/api/v1/admin/moderation/cases/{caseID}", { params: { path: { caseID: caseId } } })));
});

export const getAdminAccount = cache(async (accountId: string): Promise<AdminAccount | null> => {
  if (!isUuid(accountId)) return null;
  const client = await api();
  return orNull(async () => unwrap(await client.GET("/api/v1/admin/accounts/{accountID}", { params: { path: { accountID: accountId } } })));
});

export const getAdminVenue = cache(async (venueId: string): Promise<AdminVenue | null> => {
  if (!isUuid(venueId)) return null;
  const client = await api();
  return orNull(async () => unwrap(await client.GET("/api/v1/admin/venues/{venueID}", { params: { path: { venueID: venueId } } })));
});

export async function getMetrics(): Promise<{ attendance: AttendanceMetrics; funnel: FunnelMetrics }> {
  const client = await api();
  const [attendance, funnel] = await Promise.all([
    client.GET("/api/v1/admin/metrics/attendance").then(unwrap),
    client.GET("/api/v1/admin/metrics/funnel").then(unwrap),
  ]);
  return { attendance, funnel };
}

/** The player's own cases, newest first ("Báo cáo của tôi"). */
export async function listMyCases(cursor?: string): Promise<Page<MyModerationCase>> {
  const client = await api();
  return firstOrNext(
    async (after) => unwrap(await client.GET("/api/v1/me/moderation/cases", { params: { query: after ? { cursor: after } : {} } })),
    cursor,
  );
}

/**
 * Display names for account ids, from public profiles. The admin API carries ids only; a player
 * without a finished profile has no public name, and a failed read must not take the queue down.
 */
export async function displayNames(ids: string[]): Promise<Map<string, string>> {
  const unique = [...new Set(ids.filter(isUuid))];
  const names = new Map<string, string>();
  await Promise.all(
    unique.map(async (id) => {
      try {
        const player = await getPublicPlayer(id);
        if (player) names.set(id, player.displayName);
      } catch (error) {
        unstable_rethrow(error);
        console.warn("Could not load a display name for the Admin console", error);
      }
    }),
  );
  return names;
}

/**
 * How the console names accounts in a case (reporter, target, the admins in its audit): the public
 * display name, else the email from the admin API (admins rarely have a player profile), else a plain
 * "Tài khoản không còn" so a missing account never breaks the page.
 */
export async function whoIs(ids: string[]): Promise<Map<string, string>> {
  const names = await displayNames(ids);
  const rest = [...new Set(ids.filter((id) => isUuid(id) && !names.has(id)))];
  await Promise.all(
    rest.map(async (id) => {
      try {
        const account = await getAdminAccount(id);
        names.set(id, account?.email ?? "Tài khoản không còn");
      } catch (error) {
        unstable_rethrow(error);
        console.warn("Could not load an account for the Admin console", error);
        names.set(id, "Không đọc được tài khoản");
      }
    }),
  );
  return names;
}
