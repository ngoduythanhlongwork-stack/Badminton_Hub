import "server-only";
import createClient, { type Client, type Middleware } from "openapi-fetch";
import { headers } from "next/headers";
import { serverEnv } from "../env";
import { getSession } from "../session/session";
import type { paths } from "./schema";

/**
 * Operations the contract marks `security: [{}, {bearerAuth: []}]`: a token is optional, but a
 * stale one gets 401 instead of the guest view. `client.test.ts` keeps this list in step with openapi.json.
 */
export const OPTIONAL_AUTH_OPERATIONS: ReadonlySet<string> = new Set(["GET /api/v1/matches/{matchID}"]);

export type ApiClient = Client<paths>;

type ClientOptions = {
  baseUrl: string;
  accessToken?: string;
  /** The incoming X-Forwarded-For, passed on unchanged so the API rate-limits the visitor, not the web server. */
  forwardedFor?: string | null;
  fetch?: (request: Request) => Promise<Response>;
};

export function createApiClient({ baseUrl, accessToken, forwardedFor, fetch = globalThis.fetch }: ClientOptions): ApiClient {
  const client = createClient<paths>({ baseUrl, fetch });
  const middleware: Middleware = {
    onRequest({ request }) {
      if (accessToken) request.headers.set("authorization", `Bearer ${accessToken}`);
      if (forwardedFor) request.headers.set("x-forwarded-for", forwardedFor);
      return request;
    },
    async onResponse({ request, response, schemaPath }) {
      if (
        response.status !== 401 ||
        !request.headers.has("authorization") ||
        !OPTIONAL_AUTH_OPERATIONS.has(`${request.method} ${schemaPath}`)
      ) {
        return response;
      }
      const body = await response
        .clone()
        .json()
        .catch(() => null);
      if (body?.error?.code !== "invalid_access_token") return response;
      // A public page must still render for a visitor whose token just expired: ask again as a guest.
      const guest = new Request(request);
      guest.headers.delete("authorization");
      return fetch(guest);
    },
  };
  client.use(middleware);
  return client;
}

/**
 * The API client for the current request: the session's token, if any, and the visitor's X-Forwarded-For.
 * `anonymous` leaves the token off (login, registration, password reset); `accessToken` uses a token
 * that is not in the session yet (reading /me right after login).
 */
export async function api(options: { anonymous?: boolean; accessToken?: string } = {}): Promise<ApiClient> {
  const incoming = await headers();
  const accessToken = options.accessToken ?? (options.anonymous ? undefined : (await getSession()).accessToken);
  return createApiClient({
    baseUrl: serverEnv().apiBaseUrl,
    accessToken,
    forwardedFor: incoming.get("x-forwarded-for"),
  });
}
