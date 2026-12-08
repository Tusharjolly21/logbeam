import { isBot } from "@logbeam/shared";
import { DATACENTER_ASNS } from "./datacenter-asns";
import { SPAM_DOMAINS } from "./referrer-spam";

/**
 * Traffic filter, applied at the edge before anything is stored, the way Plausible filters bots:
 * - known bots, crawlers, headless and automated browsers by user agent (packages/shared isBot);
 * - visits from hosting and data-center networks, by the network number (ASN) Cloudflare gives each
 *   request (`request.cf.asn`). The address itself is never read for this. Real people rarely browse
 *   from a data center, scrapers and fake-traffic tools nearly always do;
 * - fake visits whose referrer is a known referrer-spam domain (they advertise themselves in reports).
 *
 * Kept on purpose: VPNs and privacy relays (iCloud Private Relay egresses through Akamai and Fastly,
 * Cloudflare WARP through Cloudflare), so those networks are never treated as data centers.
 */
export type FilterReason = "bot_user_agent" | "datacenter" | "referrer_spam";

/** Content and privacy-relay networks that carry real people's traffic, even though they are hosting companies. */
export const RELAY_ASNS: ReadonlySet<number> = new Set([
  13335, // Cloudflare (WARP, 1.1.1.1 app)
  16625, // Akamai
  20940, // Akamai International
  36183, // Akamai (iCloud Private Relay)
  54113, // Fastly (iCloud Private Relay)
]);

const DATACENTERS: ReadonlySet<number> = new Set(DATACENTER_ASNS.filter((asn) => !RELAY_ASNS.has(asn)));
const SPAM: ReadonlySet<string> = new Set(SPAM_DOMAINS);

/** The ASN Cloudflare attached to the request, if any (only Workers have `cf`). */
export function requestAsn(request: Request): number | null {
  const asn = (request as Request & { cf?: { asn?: unknown } }).cf?.asn;
  return typeof asn === "number" && Number.isInteger(asn) && asn > 0 ? asn : null;
}

export function isDatacenterAsn(asn: number | null): boolean {
  return asn !== null && DATACENTERS.has(asn);
}

/** Why a whole request is filtered out, or null to keep it. */
export function requestFilter(request: Request, userAgent: string): FilterReason | null {
  if (isBot(userAgent)) return "bot_user_agent";
  if (isDatacenterAsn(requestAsn(request))) return "datacenter";
  return null;
}

/** Whether a referrer host (as stored: no scheme, no www handling needed) is a spam domain or one of its subdomains. */
export function isSpamReferrer(host: string): boolean {
  if (!host) return false;
  let h = host.toLowerCase().replace(/\.$/, "");
  for (;;) {
    if (SPAM.has(h)) return true;
    const dot = h.indexOf(".");
    if (dot < 0) return false;
    h = h.slice(dot + 1);
  }
}
