const FALLBACK = "/matches";
const ORIGIN = "http://internal.invalid";

/**
 * Where to go after login. Accepts only a path on this site; anything that could leave it
 * (absolute URLs, protocol-relative `//host`, backslash tricks, other schemes) falls back to /matches.
 */
export function safeNext(value: string | null | undefined): string {
  return internalPath(value) ?? FALLBACK;
}

/** The same check as safeNext, but null when there is no usable path, so the caller can pick its own default. */
export function internalPath(value: string | null | undefined): string | null {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return null;
  let decoded: string;
  try {
    decoded = decodeURIComponent(value);
  } catch {
    return null;
  }
  if (decoded.includes("\\") || /[\u0000-\u001f]/.test(decoded) || decoded.startsWith("//")) return null;
  const url = new URL(value, ORIGIN);
  // Dot segments are removed here, so "/.//evil.example" only becomes "//evil.example" at this point.
  if (url.origin !== ORIGIN || url.pathname.startsWith("//") || url.pathname === "/login") return null;
  return `${url.pathname}${url.search}${url.hash}`;
}
