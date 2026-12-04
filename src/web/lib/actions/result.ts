import { ApiError, messageFor, NETWORK_ERROR } from "../api/errors";

/** What every Server Action returns, so forms render errors without try/catch. */
export type ActionResult<T = void> =
  | { ok: true; data: T }
  | { ok: false; code: string; message: string; fieldErrors?: Record<string, string> };

/** Vietnamese copy for the user; the API's English message and request id stay in the server log. */
export function toActionError(error: unknown): ActionResult<never> {
  if (error instanceof ApiError) {
    const fields = error.details?.fields;
    return {
      ok: false,
      code: error.code,
      message: messageFor(error.code),
      ...(fields && typeof fields === "object" ? { fieldErrors: fields as Record<string, string> } : {}),
    };
  }
  return { ok: false, code: NETWORK_ERROR, message: messageFor(NETWORK_ERROR) };
}
