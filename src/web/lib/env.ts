/** Server-only configuration. Never prefix these with NEXT_PUBLIC_: the browser must not see them (ADR-021). */
export type ServerEnv = {
  apiBaseUrl: string;
  sessionSecret: string;
  production: boolean;
};

const MIN_SECRET_LENGTH = 32;

export function serverEnv(): ServerEnv {
  const production = process.env.NODE_ENV === "production";
  const sessionSecret = process.env.SESSION_SECRET ?? "";
  if (!sessionSecret) {
    throw new Error("SESSION_SECRET is required: it encrypts the session cookie.");
  }
  if (sessionSecret.length < MIN_SECRET_LENGTH) {
    throw new Error(`SESSION_SECRET must be at least ${MIN_SECRET_LENGTH} characters.`);
  }
  const apiBaseUrl = process.env.API_BASE_URL || (production ? "" : "http://localhost:5080");
  if (!apiBaseUrl) {
    throw new Error("API_BASE_URL is required in production.");
  }
  if (!/^https?:\/\/[^/]/.test(apiBaseUrl) || !URL.canParse(apiBaseUrl)) {
    throw new Error("API_BASE_URL must be an http(s) URL, for example http://localhost:5080.");
  }
  return { apiBaseUrl: apiBaseUrl.replace(/\/+$/, ""), sessionSecret, production };
}
