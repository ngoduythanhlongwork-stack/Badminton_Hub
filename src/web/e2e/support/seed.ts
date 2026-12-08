import { spawnSync } from "node:child_process";
import path from "node:path";
import { test, type Page } from "@playwright/test";
import { createPlayer, PROFILE } from "./accounts";

/*
 * Real venues and matches for discovery specs (plan F5), made through the API as an admin and an
 * approved Host. Each spec gives its venues an area of its own (`uniqueArea`) and filters by it, so
 * matches left by other tests or earlier runs never change what it sees.
 */

const API_URL = process.env.E2E_API_URL ?? "http://localhost:5080";

/** Re-login well inside the API's 15-minute access-token lifetime, so long or --ui runs keep working. */
const ADMIN_TOKEN_MAX_AGE_MS = 10 * 60_000;
let admin: { token: string; at: number } | null = null;

/** The E2E admin's auth header, logged in once per worker and again when the token gets old. */
async function adminHeaders(page: Page) {
  if (!admin || Date.now() - admin.at > ADMIN_TOKEN_MAX_AGE_MS) {
    if (process.env.E2E_ADMIN_READY !== "1") {
      throw new Error("No E2E admin: the API was not reachable when the run started (e2e/support/global-setup.ts).");
    }
    const response = await page.request.post(`${API_URL}/api/v1/auth/login`, {
      data: { email: process.env.E2E_ADMIN_EMAIL, password: process.env.E2E_ADMIN_PASSWORD },
    });
    if (!response.ok()) throw new Error(`E2E admin login returned ${response.status()}: ${await response.text()}`);
    admin = { token: ((await response.json()) as { accessToken: string }).accessToken, at: Date.now() };
  }
  return { authorization: `Bearer ${admin.token}` };
}

async function ok(response: Awaited<ReturnType<Page["request"]["post"]>>, what: string): Promise<{ id: string }> {
  if (!response.ok()) throw new Error(`${what} returned ${response.status()}: ${await response.text()}`);
  return response.status() === 204 ? { id: "" } : ((await response.json()) as { id: string });
}

let areaCounter = 0;

/** "Khu E2E 37-2-1733300000000-1": unique per run, worker and call, within the API's 120 characters. */
export function uniqueArea(): string {
  areaCounter += 1;
  return `Khu E2E ${process.env.E2E_RUN_OCTET ?? 1}-${test.info().workerIndex}-${Date.now()}-${areaCounter}`;
}

export type Host = Awaited<ReturnType<typeof createPlayer>>;

/** A player the admin approved as a Host (organizer application, D-24). */
export async function createHost(page: Page, displayName = "Lê Minh Khang"): Promise<Host> {
  const host = await createPlayer(page, displayName);
  const application = await ok(
    await page.request.post(`${API_URL}/api/v1/organizer-applications`, {
      headers: { authorization: `Bearer ${host.accessToken}` },
      data: { reason: "Tổ chức kèo giao lưu cuối tuần", contact: host.email },
    }),
    "organizer application",
  );
  await ok(
    await page.request.post(`${API_URL}/api/v1/admin/organizer-applications/${application.id}/review`, {
      headers: await adminHeaders(page),
      data: { decision: "APPROVED", rationale: "E2E" },
    }),
    "organizer review",
  );
  return host;
}

/** A player's organizer application as they would send it from /profile/organizer, without the screens. */
export async function applyToOrganize(page: Page, player: Host, contact = "Zalo 0900 000 000"): Promise<void> {
  await ok(
    await page.request.post(`${API_URL}/api/v1/organizer-applications`, {
      headers: { authorization: `Bearer ${player.accessToken}` },
      data: { reason: "Tổ chức kèo giao lưu cuối tuần", contact },
    }),
    "organizer application",
  );
}

/** The admin decides the player's latest application (F10 will do this on screen). */
export async function reviewApplication(page: Page, player: Host, decision: "APPROVED" | "REJECTED", rationale: string): Promise<void> {
  const latest = await page.request.get(`${API_URL}/api/v1/me/organizer-application`, {
    headers: { authorization: `Bearer ${player.accessToken}` },
  });
  const application = await ok(latest, "my organizer application");
  await ok(
    await page.request.post(`${API_URL}/api/v1/admin/organizer-applications/${application.id}/review`, {
      headers: await adminHeaders(page),
      data: { decision, rationale },
    }),
    "organizer review",
  );
}

/** Joins (or asks to join) as `player` through the API, so Host specs start with someone to decide on. */
export async function joinAs(page: Page, player: Host, matchId: string): Promise<void> {
  await ok(
    await page.request.post(`${API_URL}/api/v1/matches/${matchId}/join`, {
      headers: { authorization: `Bearer ${player.accessToken}`, "idempotency-key": `e2e-join-${matchId}-${player.accountId}` },
    }),
    "join match",
  );
}

export type Venue = { id: string; name: string; area: string; address: string };

export async function createVenue(page: Page, area: string, name = "Sân cầu lông Phú Thọ"): Promise<Venue> {
  const venue = await ok(
    await page.request.post(`${API_URL}/api/v1/venues`, {
      headers: await adminHeaders(page),
      data: {
        name,
        address: "1 Lữ Gia",
        area,
        timeZone: "Asia/Ho_Chi_Minh",
        // Publishing requires coordinates even though the web app never shows a map.
        latitude: 10.77,
        longitude: 106.66,
        openingHours: ["05:00–22:00"],
        amenities: ["Gửi xe", "Nước uống"],
        courts: ["Sân 1", "Sân 2"],
        price: {
          amountMinor: 120000,
          currency: "VND",
          unit: "HOUR",
          sourceKind: "VENUE",
          updatedAt: new Date().toISOString(),
        },
      },
    }),
    "create venue",
  );
  await ok(
    await page.request.post(`${API_URL}/api/v1/venues/${venue.id}/publish`, {
      headers: await adminHeaders(page),
    }),
    "publish venue",
  );
  return { id: venue.id, name, area, address: "1 Lữ Gia" };
}

/** Today's date in Vietnam plus `days`, at `hour`:`minute` Vietnamese time, as an instant. */
export function vietnamTime(days: number, hour: number, minute = 0): Date {
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(new Date());
  const base = new Date(`${today}T00:00:00+07:00`);
  return new Date(base.getTime() + days * 86_400_000 + (hour * 60 + minute) * 60_000);
}

type MatchInput = {
  title?: string;
  startAt?: Date;
  minutes?: number;
  minLevel?: number;
  maxLevel?: number;
  format?: "SINGLES" | "DOUBLES" | "MIXED";
  style?: "CASUAL" | "SOCIAL" | "TRAINING" | "COMPETITIVE";
  feeMinor?: number;
  depositMinor?: number;
  /** Where the money goes; defaults to a demo account whenever the match has a fee. */
  paymentRecipient?: string;
  paymentInstructions?: string;
  capacity?: number;
  joinMode?: "INSTANT" | "APPROVAL_REQUIRED";
};

/** Payment details for seeded paid matches: a made-up account, never a real one. */
export const DEMO_RECIPIENT = "Ngân hàng Demo · 0000 1111 2222 · LE MINH KHANG";
export const DEMO_INSTRUCTIONS = "Nội dung chuyển khoản: tên của bạn + ngày chơi.";

/** A published match (OPEN). Defaults fit PROFILE, so a player with that profile gets it recommended. */
export async function createMatch(page: Page, host: Host, venue: Venue, input: MatchInput = {}) {
  const startAt = input.startAt ?? vietnamTime(2, 19);
  const endAt = new Date(startAt.getTime() + (input.minutes ?? 120) * 60_000);
  const match = await ok(
    await page.request.post(`${API_URL}/api/v1/matches`, {
      headers: { authorization: `Bearer ${host.accessToken}` },
      data: {
        title: input.title ?? "Giao lưu đánh đôi tối thứ Bảy",
        description: "Kèo giao lưu vui vẻ, đổi cặp sau mỗi set.",
        format: input.format ?? "DOUBLES",
        style: input.style ?? "SOCIAL",
        rules: "Đến trước 10 phút để khởi động.",
        venueId: venue.id,
        court: "Sân 1",
        startAt: startAt.toISOString(),
        endAt: endAt.toISOString(),
        minLevel: input.minLevel ?? 2,
        maxLevel: input.maxLevel ?? 5,
        capacity: input.capacity ?? 8,
        feeMinor: input.feeMinor ?? 80000,
        depositMinor: input.depositMinor ?? 0,
        currency: "VND",
        ...((input.feeMinor ?? 80000) > 0 && {
          paymentRecipient: input.paymentRecipient ?? DEMO_RECIPIENT,
          paymentInstructions: input.paymentInstructions ?? DEMO_INSTRUCTIONS,
        }),
        joinMode: input.joinMode ?? "INSTANT",
        hostPlays: true,
        courtAttested: true,
      },
    }),
    "create match",
  );
  await ok(
    await page.request.post(`${API_URL}/api/v1/matches/${match.id}/publish`, {
      headers: { authorization: `Bearer ${host.accessToken}` },
    }),
    "publish match",
  );
  return {
    id: match.id as string,
    title: (input.title ?? "Giao lưu đánh đôi tối thứ Bảy") as string,
    startAt,
    endAt,
  };
}

/** How many places are taken, as the API counts them (the Host who plays holds one). */
export async function occupiedPlaces(page: Page, matchId: string): Promise<number> {
  const response = await page.request.get(`${API_URL}/api/v1/matches/${matchId}`);
  if (!response.ok()) throw new Error(`get match returned ${response.status()}: ${await response.text()}`);
  return ((await response.json()) as { occupied: number }).occupied;
}

export async function cancelMatch(page: Page, host: Host, matchId: string): Promise<void> {
  await ok(
    await page.request.post(`${API_URL}/api/v1/matches/${matchId}/cancel`, {
      headers: {
        authorization: `Bearer ${host.accessToken}`,
        "idempotency-key": `e2e-cancel-${matchId}`,
      },
      data: { reason: "Sân báo bảo trì" },
    }),
    "cancel match",
  );
}

/** A player whose profile matches the defaults of `createMatch` and plays in `area`. */
export async function createPlayerIn(page: Page, area: string, displayName = "Phạm Thu Hà") {
  return createPlayer(page, displayName, { regularArea: area });
}

export { PROFILE };

/* Paid matches (plan F8): what the API holds, read and written as the player or the Host. */

type Account = { accessToken: string };

export type HoldState = { status: string; expiresAt: string; transferReportedAt: string | null };
export type ParticipationState = { id: string; status: string; hold?: HoldState };

/** The player's participation in a match, with its hold, as the API has it now. */
export async function participationOf(page: Page, player: Account, matchId: string): Promise<ParticipationState> {
  const response = await page.request.get(`${API_URL}/api/v1/matches/${matchId}/participation`, {
    headers: { authorization: `Bearer ${player.accessToken}` },
  });
  if (!response.ok()) throw new Error(`participation returned ${response.status()}: ${await response.text()}`);
  return (await response.json()) as ParticipationState;
}

export type Obligation = { id: string; purpose: "MATCH_DEPOSIT" | "MATCH_PAYMENT"; amountMinor: number; status: string };

/** The participation's obligations; they are written by the outbox shortly after joining, so this waits for them. */
export async function obligationsOf(page: Page, account: Account, participationId: string): Promise<Obligation[]> {
  for (let attempt = 0; attempt < 40; attempt++) {
    const response = await page.request.get(`${API_URL}/api/v1/participations/${participationId}/payment-obligations`, {
      headers: { authorization: `Bearer ${account.accessToken}` },
    });
    if (response.ok()) return ((await response.json()) as { items: Obligation[] }).items;
    if (response.status() !== 404) throw new Error(`obligations returned ${response.status()}: ${await response.text()}`);
    await page.waitForTimeout(250);
  }
  throw new Error(`no obligations for ${participationId} after 10 s`);
}

export type TransferReport = { id: string; obligationId: string; amountMinor: number; reference: string; status: string };

/** Transfer reports on the participation (player or Host). */
export async function transferReportsOf(page: Page, account: Account, participationId: string): Promise<TransferReport[]> {
  const response = await page.request.get(`${API_URL}/api/v1/participations/${participationId}/payment-ledger`, {
    headers: { authorization: `Bearer ${account.accessToken}` },
  });
  if (!response.ok()) throw new Error(`ledger returned ${response.status()}: ${await response.text()}`);
  return ((await response.json()) as { transferReports: TransferReport[] }).transferReports;
}

/** The player reports a transfer of the whole obligation of `purpose` (the deposit by default). */
export async function reportTransferAs(
  page: Page,
  player: Account,
  participationId: string,
  reference: string,
  purpose: Obligation["purpose"] = "MATCH_DEPOSIT",
): Promise<TransferReport> {
  const obligation = (await obligationsOf(page, player, participationId)).find((item) => item.purpose === purpose);
  if (!obligation) throw new Error(`no ${purpose} obligation on ${participationId}`);
  const response = await page.request.post(`${API_URL}/api/v1/payment-obligations/${obligation.id}/transfer-reports`, {
    headers: { authorization: `Bearer ${player.accessToken}`, "idempotency-key": `e2e-report-${obligation.id}-${reference}` },
    data: { amountMinor: obligation.amountMinor, claimedAt: new Date().toISOString(), reference },
  });
  if (!response.ok()) throw new Error(`transfer report returned ${response.status()}: ${await response.text()}`);
  return (await response.json()) as TransferReport;
}

/** The Host confirms they received `amountMinor` for a report. */
export async function acknowledgeAs(page: Page, host: Account, reportId: string, amountMinor: number): Promise<void> {
  const response = await page.request.post(`${API_URL}/api/v1/transfer-reports/${reportId}/acknowledge`, {
    headers: { authorization: `Bearer ${host.accessToken}`, "idempotency-key": `e2e-ack-${reportId}` },
    data: { amountReceivedMinor: amountMinor },
  });
  if (!response.ok()) throw new Error(`acknowledge returned ${response.status()}: ${await response.text()}`);
}

/* Trust and play (plan F9): room messages, attendance and completion, made through the API. */

/** Posts one room message as `sender`, with its own idempotency key. */
export async function sendMessageAs(page: Page, sender: Account, matchId: string, body: string): Promise<{ id: string }> {
  return ok(
    await page.request.post(`${API_URL}/api/v1/matches/${matchId}/room/messages`, {
      headers: { authorization: `Bearer ${sender.accessToken}`, "idempotency-key": crypto.randomUUID() },
      data: { body },
    }),
    "send room message",
  );
}

/** The Host records a player as present (CHECKED_IN) or absent (NO_SHOW). */
export async function recordAttendanceAs(
  page: Page,
  host: Account,
  matchId: string,
  participationId: string,
  status: "CHECKED_IN" | "NO_SHOW",
): Promise<void> {
  await ok(
    await page.request.post(`${API_URL}/api/v1/matches/${matchId}/participants/${participationId}/attendance`, {
      headers: { authorization: `Bearer ${host.accessToken}`, "idempotency-key": crypto.randomUUID() },
      data: { status },
    }),
    "record attendance",
  );
}

/**
 * Makes a match finished now: `go run ./cmd/e2e-fixture complete-match`, which moves its times back
 * past the 24-hour completion line and runs the API's own completion. Reviews open only on a completed
 * match, which no test can wait a day for. Needs DATABASE_URL, like the admin bootstrap.
 */
export function completeMatch(matchId: string): void {
  if (!process.env.DATABASE_URL) throw new Error("Completing a match needs DATABASE_URL (the API's own value); see src/web/README.md.");
  // CI builds the tool once (E2E_FIXTURE_BIN): ten workers compiling it at once would eat the test timeout.
  const bin = process.env.E2E_FIXTURE_BIN;
  const [command, args] = bin ? [bin, ["complete-match", matchId]] : ["go", ["run", "./cmd/e2e-fixture", "complete-match", matchId]];
  const run = spawnSync(command, args, {
    cwd: path.resolve(__dirname, "../../../backend"),
    env: { ...process.env, E2E_FIXTURES: "1" },
    encoding: "utf8",
  });
  if (run.status !== 0) throw new Error(`e2e-fixture complete-match failed: ${run.stderr.trim()}`);
}

/* Admin (plan F10): reports, and the admin's own moves when a test only needs their result. */

export type AbuseReport = {
  subjectType: "USER" | "MATCH" | "MESSAGE";
  subjectId: string;
  targetActorId?: string;
  reason: "SPAM" | "FRAUD" | "HARASSMENT" | "FAKE_SKILL" | "NO_SHOW" | "OTHER";
  description: string;
};

/** A report as `reporter` sends it from a report panel; the API opens a moderation case for it. */
export async function reportAs(page: Page, reporter: Account, report: AbuseReport): Promise<{ id: string }> {
  return ok(
    await page.request.post(`${API_URL}/api/v1/moderation/reports`, {
      headers: { authorization: `Bearer ${reporter.accessToken}` },
      data: report,
    }),
    "abuse report",
  );
}

/** The E2E admin takes the case (assignment is always to oneself). */
export async function assignCaseAsAdmin(page: Page, caseId: string): Promise<void> {
  await ok(
    await page.request.post(`${API_URL}/api/v1/admin/moderation/cases/${caseId}/assign`, { headers: await adminHeaders(page) }),
    "assign case",
  );
}

/** The E2E admin records a decision; `resolved` closes the case, otherwise it stays DECIDED (open to a correction). */
export async function decideCaseAsAdmin(page: Page, caseId: string, decision: string, resolved: boolean): Promise<void> {
  await ok(
    await page.request.post(`${API_URL}/api/v1/admin/moderation/cases/${caseId}/decide`, {
      headers: await adminHeaders(page),
      data: { decision, resolved },
    }),
    "decide case",
  );
}

/** The case's status as the admin reads it. */
export async function caseStatus(page: Page, caseId: string): Promise<string> {
  const response = await page.request.get(`${API_URL}/api/v1/admin/moderation/cases/${caseId}`, { headers: await adminHeaders(page) });
  if (!response.ok()) throw new Error(`case detail returned ${response.status()}: ${await response.text()}`);
  return ((await response.json()) as { case: { status: string } }).case.status;
}

/** Sets an account's state as the E2E admin; tests use it to put an account back the way they found it. */
export async function setAccountStateAsAdmin(page: Page, accountId: string, state: "ACTIVE" | "RESTRICTED" | "SUSPENDED"): Promise<void> {
  await ok(
    await page.request.post(`${API_URL}/api/v1/admin/accounts/${accountId}/state`, {
      headers: await adminHeaders(page),
      data: { state, rationale: "E2E dọn trạng thái" },
    }),
    "set account state",
  );
}

/** The E2E admin's own account id. */
export async function adminAccountId(page: Page): Promise<string> {
  const response = await page.request.get(`${API_URL}/api/v1/me`, { headers: await adminHeaders(page) });
  if (!response.ok()) throw new Error(`admin /me returned ${response.status()}: ${await response.text()}`);
  return ((await response.json()) as { account: { id: string } }).account.id;
}

/** The E2E admin's credentials, for specs that sign in as the admin on screen. */
export function adminCredentials(): { email: string; password: string } {
  if (process.env.E2E_ADMIN_READY !== "1") throw new Error("No E2E admin: see e2e/support/global-setup.ts.");
  return { email: process.env.E2E_ADMIN_EMAIL ?? "", password: process.env.E2E_ADMIN_PASSWORD ?? "" };
}
