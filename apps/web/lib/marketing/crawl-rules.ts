// No imports: next.config.ts reads this file before the app's path aliases exist.

/**
 * Paths crawlers may not fetch: the app, its API and one-off links from emails. Share links and launch recaps
 * are left fetchable on purpose: link-preview bots (X, LinkedIn) obey robots.txt and need the page to draw the
 * card, and a crawler has to fetch a page to see its `noindex` (see NOINDEX_SOURCES).
 */
export const PRIVATE_PATHS = [
  "/api/",
  "/dashboard",
  "/settings",
  "/billing",
  "/sites",
  "/oauth/",
  "/invite",
  "/unsubscribe",
  "/verify-email",
  "/reset-password",
] as const;

/** Allowed even though a disallowed path contains them: site and brand icons that public pages show. */
export const PUBLIC_UNDER_PRIVATE = ["/", "/api/icons/"] as const;

/** Public by link but never in search results: an X-Robots-Tag header on top of the pages' own `noindex`, so their share images are kept out too. */
export const NOINDEX_SOURCES = ["/share/:path*", "/recap/:path*"] as const;
export const NOINDEX_HEADER = { key: "X-Robots-Tag", value: "noindex, nofollow" } as const;
