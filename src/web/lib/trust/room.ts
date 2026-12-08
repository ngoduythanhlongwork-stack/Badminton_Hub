import type { components } from "@/lib/api/schema";

/*
 * The match room (plan F9): who may write, how long a message may be, and how pages of messages
 * join up. Pure functions, used by the page, the BFF poll and the composer; the API keeps the final
 * word (communication.Send, matches RoomAccess).
 */

export type Message = components["schemas"]["Message"];
export type MessagePage = components["schemas"]["MessagePage"];

/** D-21: the API counts characters (runes) after trimming. */
export const MESSAGE_MAX = 2000;
/** The API keeps sending open this long after the match ends, and reading 30 days. */
const SEND_DAYS = 7;
const DAY = 86_400_000;
/** How often an open room reads again while its tab is visible. */
export const POLL_MS = 5000;

/** Characters as the API counts them: code points, so an emoji is one. */
export function messageLength(body: string): number {
  return [...body.trim()].length;
}

/** Why a message cannot be sent as written, or null when it can. */
export function checkMessage(body: string): string | null {
  const length = messageLength(body);
  if (length === 0) return "Viết tin nhắn trước khi gửi.";
  if (length > MESSAGE_MAX) return "Tin nhắn dài tối đa 2.000 ký tự.";
  return null;
}

/**
 * Whether this account may still write here, by the API's rule: the Host, or a player whose place
 * counts (in, checked in, completed), on a match that is not cancelled, until 7 days after its end.
 * Anyone else who may read (someone who left) reads only.
 */
export function canWrite(input: {
  isHost: boolean;
  participationStatus: string | null;
  matchStatus: string;
  endAt: string;
  now: Date;
}): boolean {
  if (input.matchStatus === "CANCELLED") return false;
  if (input.now.getTime() > new Date(input.endAt).getTime() + SEND_DAYS * DAY) return false;
  if (input.isHost) return true;
  return input.participationStatus === "JOINED" || input.participationStatus === "CHECKED_IN" || input.participationStatus === "COMPLETED";
}

function order(a: Message, b: Message): number {
  return a.createdAt === b.createdAt ? a.id.localeCompare(b.id) : a.createdAt.localeCompare(b.createdAt);
}

/** One conversation from pages read at different times: each message once, oldest first. */
export function mergeMessages(...lists: Message[][]): Message[] {
  const byId = new Map<string, Message>();
  for (const list of lists) for (const message of list) byId.set(message.id, message);
  return [...byId.values()].sort(order);
}

/** "Hôm nay", "Hôm qua" or "Thứ Hai, 07/12": the day a message was written, on the venue's calendar. */
export function dayLabel(instant: string, timeZone: string, now: Date): string {
  const day = (value: Date) => new Intl.DateTimeFormat("en-CA", { timeZone }).format(value);
  const at = new Date(instant);
  if (day(at) === day(now)) return "Hôm nay";
  if (day(at) === day(new Date(now.getTime() - DAY))) return "Hôm qua";
  const weekday = new Intl.DateTimeFormat("vi-VN", { weekday: "long", timeZone }).format(at);
  const parts = new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", timeZone }).formatToParts(at);
  const part = (type: string) => parts.find((item) => item.type === type)?.value;
  return `${weekday}, ${part("day")}/${part("month")}`;
}

/** Messages under the day they were written, in order, so the room can print a line per day. */
export function byDay(messages: Message[], timeZone: string, now: Date): { day: string; messages: Message[] }[] {
  const groups: { day: string; messages: Message[] }[] = [];
  for (const message of messages) {
    const day = dayLabel(message.createdAt, timeZone, now);
    const last = groups.at(-1);
    if (last && last.day === day) last.messages.push(message);
    else groups.push({ day, messages: [message] });
  }
  return groups;
}
