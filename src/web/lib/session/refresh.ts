export type Tokens = {
  accessToken: string;
  accessExpiresAt: string;
  refreshToken: string;
  refreshExpiresAt: string;
};

/** How long a rotated result answers late requests that still carry the old refresh token. */
const REUSE_MS = 30_000;

const inFlight = new Map<string, Promise<Tokens>>();
const recent = new Map<string, { tokens: Tokens; at: number }>();

/**
 * Refreshes at most once per refresh token. The API revokes the whole session family when a refresh
 * token is used twice, so concurrent callers share one call and late callers reuse its result.
 * Kept in process memory: the pilot runs one web instance (ADR-021).
 */
export function refreshOnce(refreshToken: string, call: (token: string) => Promise<Tokens>): Promise<Tokens> {
  const now = Date.now();
  for (const [token, entry] of recent) {
    if (now - entry.at >= REUSE_MS) recent.delete(token);
  }
  const reused = recent.get(refreshToken);
  if (reused) return Promise.resolve(reused.tokens);

  const pending = inFlight.get(refreshToken);
  if (pending) return pending;

  const started = call(refreshToken)
    .then((tokens) => {
      recent.set(refreshToken, { tokens, at: Date.now() });
      return tokens;
    })
    .finally(() => inFlight.delete(refreshToken));
  inFlight.set(refreshToken, started);
  return started;
}

/** Test hook: forget every cached refresh. */
export function resetRefreshCache(): void {
  inFlight.clear();
  recent.clear();
}
