const FALLBACK = "/matches";
const ORIGIN = "http://internal.invalid";

/**
 * Where to go after login. Accepts only a path on this site; anything that could leave it
 * (absolute URLs, protocol-relative `//host`, backslash tricks, other schemes) falls back to /matches.
 */
export function safeNext(value: string | null | undefined): string {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return FALLBACK;
  let decoded: string;
  try {
    decoded = decodeURIComponent(value);
  } catch {
    return FALLBACK;
  }
  if (decoded.includes("\\") || /[\u0000-\u001f]/.test(decoded) || decoded.startsWith("//")) return FALLBACK;
  const url = new URL(value, ORIGIN);
  // Dot segments are removed here, so "/.//evil.example" only becomes "//evil.example" at this point.
  if (url.origin !== ORIGIN || url.pathname.startsWith("//") || url.pathname === "/login") return FALLBACK;
  return `${url.pathname}${url.search}${url.hash}`;
}
