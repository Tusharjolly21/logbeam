/**
 * Response headers for every page and API route (next.config.ts). No full Content-Security-Policy
 * yet: Next.js's inline scripts would need per-request nonces. What is here costs nothing and
 * closes the common holes.
 */
export const SECURITY_HEADERS: ReadonlyArray<{ key: string; value: string }> = [
  // Browsers only ever use HTTPS for the domain and its subdomains for two years after a visit.
  // Not "preload": getting off the browsers' preload list takes months, so add it deliberately.
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  // No page may be shown inside another site's frame (clickjacking). Both headers, for old browsers.
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), browsing-topics=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];

/**
 * Public share pages that the owner allowed to be embedded (`/share/<token>/embed`) may sit in any site's frame;
 * the page itself shows nothing unless the owner turned embedding on. Everything else stays as above.
 */
export const EMBED_HEADERS: ReadonlyArray<{ key: string; value: string }> = SECURITY_HEADERS.filter((h) => h.key !== "X-Frame-Options").map((h) =>
  h.key === "Content-Security-Policy" ? { key: h.key, value: "frame-ancestors *; base-uri 'self'; object-src 'none'" } : h,
);

/** Every path but the embed pages (a path-to-regexp pattern, as next.config.ts headers take it). */
export const FRAMED_NEVER = "/:path((?!share/[^/]+/embed/?$).*)";
export const EMBED_PATH = "/share/:token/embed";
