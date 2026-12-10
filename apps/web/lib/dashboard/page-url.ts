import type { Dimension } from "../stats/dimensions";

/** Report rows whose value is a path on the site, so the row can open that page. */
const PAGE_DIMENSIONS: ReadonlySet<Dimension> = new Set<Dimension>(["page", "entry_page", "exit_page"]);

/** Whether a report's rows are page paths (Top pages, Entry pages, Exit pages), so each can open that page's report. */
export const isPageDimension = (dimension: Dimension): boolean => PAGE_DIMENSIONS.has(dimension);

const bare = (host: string) => host.toLowerCase().replace(/^www\./, "");

/**
 * The live URL of `path` on the site at `domain` (stored without a scheme or www), for an "open
 * this page" link. Null when there is nothing to open: no path, no domain, or a value that would
 * leave the site (a protocol-relative `//other.com`, a `javascript:` URL, another host), so a
 * recorded path can never turn the link into a jump somewhere else.
 */
export function pageUrl(domain: string, path: string): string | null {
  const host = domain.trim();
  const value = path.trim();
  if (!host || !value) return null;
  let base: URL;
  try {
    base = new URL(`https://${host}`);
  } catch {
    return null;
  }
  let url: URL;
  try {
    url = new URL(value.startsWith("/") || /^[a-z][a-z\d+.-]*:/i.test(value) ? value : `/${value}`, base);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  const own = bare(url.hostname);
  const site = bare(base.hostname);
  if (own !== site && !own.endsWith(`.${site}`)) return null;
  return url.href;
}

/**
 * The page a breakdown row stands for, when it stands for one: paths (Top pages, Entry, Exit) on
 * the site's domain, and hostnames as their home page. Null for every other report.
 */
export function dimensionUrl(dimension: Dimension, key: string, domain: string): string | null {
  if (PAGE_DIMENSIONS.has(dimension)) return pageUrl(domain, key || "/");
  if (dimension === "hostname" && key) {
    const home = pageUrl(key, "/");
    // A hostname row only opens when it belongs to the site, like every other page link.
    return home && pageUrl(domain, home) ? home : null;
  }
  return null;
}
