import "server-only";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import type { components } from "@/lib/api/schema";

export type Notification = components["schemas"]["Notification"];
export type NotificationPage = components["schemas"]["NotificationPage"];

export const NOTIFICATION_PAGE_SIZE = 20;

/** Due in-app notifications, newest first (GET /me/notifications). */
export async function listNotifications(cursor?: string): Promise<NotificationPage> {
  const query = { limit: NOTIFICATION_PAGE_SIZE, ...(cursor ? { cursor } : {}) };
  return unwrap(await (await api()).GET("/api/v1/me/notifications", { params: { query } }));
}

/**
 * The bell counts unread among the newest UNREAD_WINDOW: the API has no count, and past 9 the badge
 * says "9+" anyway, so ten items are enough to know which to show.
 */
export const UNREAD_WINDOW = 10;

export async function unreadCount(): Promise<number> {
  const page = unwrap(await (await api()).GET("/api/v1/me/notifications", { params: { query: { limit: UNREAD_WINDOW } } }));
  return page.items.filter((item) => item.readAt === null).length;
}
