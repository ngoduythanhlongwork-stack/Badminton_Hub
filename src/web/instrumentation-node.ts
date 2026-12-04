import { serverEnv } from "./lib/env";

/*
 * Refuses to start when the session or API configuration is missing (lib/env.ts). Next only logs a
 * throwing register() and then answers every request with 500, so exit instead: a crash-looping
 * container is visible, a server that says "Ready" but is broken is not.
 */
try {
  serverEnv();
} catch (error) {
  console.error(`Badminton Hub web: ${(error as Error).message}`);
  process.exit(1);
}
