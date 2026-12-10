import type { SearchConsoleProperty } from "./types";

/** Google lists properties the account was added to but cannot read yet; those return no data. */
export const readable = (p: SearchConsoleProperty) => p.permission !== "siteUnverifiedUser";

const bare = (domain: string) => domain.trim().toLowerCase().replace(/\.$/, "").replace(/^www\./, "");

/** The host a property covers, without "www.", or null when the url is not one Search Console uses for websites. */
export function propertyHost(url: string): string | null {
  if (url.startsWith("sc-domain:")) return bare(url.slice("sc-domain:".length)) || null;
  try {
    const u = new URL(url);
    return u.protocol === "https:" || u.protocol === "http:" ? bare(u.hostname) : null;
  } catch {
    return null;
  }
}

/** "example.com" for a Domain property, "https://example.com/blog/" without the scheme for a URL prefix. */
export function propertyLabel(url: string): { name: string; kind: "Domain" | "URL prefix" | "Other" } {
  if (url.startsWith("sc-domain:")) return { name: url.slice("sc-domain:".length), kind: "Domain" };
  if (/^https?:\/\//.test(url)) return { name: url.replace(/^https:\/\//, "").replace(/\/$/, ""), kind: "URL prefix" };
  return { name: url, kind: "Other" };
}

/**
 * How well a property fits the site's domain, best first: the Domain property, the site's https root (with or
 * without www), then http. Null when it does not cover the site at all. A parent Domain property (example.com for
 * app.example.com) is left for the person to pick, because its numbers include the other subdomains.
 */
function fit(url: string, domain: string): number | null {
  const d = bare(domain);
  if (url === `sc-domain:${d}`) return 0;
  if (url === `https://${d}/` || url === `https://www.${d}/`) return 1;
  if (url === `http://${d}/` || url === `http://www.${d}/`) return 2;
  return null;
}

/** The property to use without asking, when one clearly is the site's. */
export function pickProperty(domain: string, properties: SearchConsoleProperty[]): string | null {
  let best: { url: string; score: number } | null = null;
  for (const p of properties.filter(readable)) {
    const score = fit(p.url, domain);
    if (score !== null && (!best || score < best.score)) best = { url: p.url, score };
  }
  return best?.url ?? null;
}

/**
 * The properties to offer in the picker: readable website properties, the ones for this site's domain (or a parent
 * of it) first, then the rest by name. Platform properties (YouTube, TikTok...) are left out: they are not websites.
 */
export function propertyChoices(domain: string, properties: SearchConsoleProperty[]): { url: string; matches: boolean }[] {
  const d = bare(domain);
  const covers = (host: string) => d === host || d.endsWith(`.${host}`);
  return properties
    .filter(readable)
    .map((p) => ({ url: p.url, host: propertyHost(p.url) }))
    .filter((p): p is { url: string; host: string } => p.host !== null)
    .map((p) => ({ url: p.url, matches: covers(p.host), score: fit(p.url, d) ?? 3 }))
    .sort((a, b) => Number(b.matches) - Number(a.matches) || a.score - b.score || a.url.localeCompare(b.url))
    .map(({ url, matches }) => ({ url, matches }));
}
