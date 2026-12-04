"use client";

import { useCallback, useState } from "react";

/**
 * One Idempotency-Key per user intent. Keep it across retries of the same submit so the API
 * replays instead of creating a second join or payment; call renew() once the intent succeeded.
 */
export function useIdempotencyKey(): { key: string; renew: () => void } {
  const [key, setKey] = useState(() => crypto.randomUUID());
  const renew = useCallback(() => setKey(crypto.randomUUID()), []);
  return { key, renew };
}
