/**
 * Whether the collector should count events from `origin` for a site whose Allowed origins are `allowed`.
 *
 * An exact match always counts. Beyond that, an origin counts when it is one of the allowed origins' own variants,
 * which a site owner never means to tell apart and should never be asked to list:
 * - http and https: a page on http://example.com is the same site as https://example.com, served without the
 *   upgrade to https (a typed address, an old link, a host that answers http too).
 * - www and no www: www.example.com and example.com are one site, served without a redirect between them.
 *
 * Anything else stays refused: another host or subdomain (shop.example.com), or another non-default port. Browsers
 * send Origin already normalized (lower case host, no trailing slash, no default port), and Allowed origins are
 * stored the same way (parseOrigins), so case, slashes and default ports never need handling here.
 */
export function isAllowedOrigin(origin: string | null | undefined, allowed: readonly string[]): boolean {
  if (!origin) return false;
  if (allowed.includes(origin)) return true;
  const key = siteKey(origin);
  return key !== null && allowed.some((a) => siteKey(a) === key);
}

/** The part of an origin that names the site: host without a leading "www.", plus any non-default port. */
function siteKey(origin: string): string | null {
  let u: URL;
  try {
    u = new URL(origin);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  const host = u.hostname.toLowerCase().replace(/\.$/, "");
  if (!host) return null;
  // "www.com" is a site of its own, not "com".
  const site = host.startsWith("www.") && host.indexOf(".", 4) > 0 ? host.slice(4) : host;
  // URL drops the scheme's default port, so https://x.com:443 and http://x.com:80 both give "".
  return `${site}:${u.port}`;
}
