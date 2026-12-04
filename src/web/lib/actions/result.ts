import { unstable_rethrow } from "next/navigation";
import { ApiError, messageFor, NETWORK_ERROR } from "../api/errors";

/** What every Server Action returns, so forms render errors without try/catch. */
export type ActionResult<T = void> =
  | { ok: true; data: T }
  | { ok: false; code: string; message: string; fieldErrors?: Record<string, string> };

/**
 * Turns a failure into Vietnamese copy for the user and logs what the user does not see.
 * redirect()/notFound() inside the action's try block are re-thrown so Next can act on them.
 */
export function toActionError(error: unknown): ActionResult<never> {
  unstable_rethrow(error);
  if (error instanceof ApiError) {
    // 4xx is the visitor's input or state (wrong password, match full); only 5xx is ours to fix.
    const log = error.status >= 500 ? console.error : console.warn;
    log("API request failed", { status: error.status, code: error.code, requestId: error.requestId, message: error.message });
    return { ok: false, code: error.code, message: messageFor(error.code) };
  }
  console.error("Server Action failed", error);
  return { ok: false, code: NETWORK_ERROR, message: messageFor(NETWORK_ERROR) };
}
