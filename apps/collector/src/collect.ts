import {
  ADDON_EVENTS,
  canonicalReferrerHost,
  parseUserAgent,
  privateVisitorId,
  sameSiteHost,
  partitionBatch,
  sanitizeUrl,
  type IncomingEvent,
  type RejectedEvent,
  type RevenueEventType,
} from "@logbeam/shared";
import { cleanOrigin, isAllowedOrigin, isDevOrigin, type ExclusionMatcher, type SiteSignal } from "@logbeam/sites";
import { handleRevenue } from "./revenue";
import { handleServerEvents } from "./server-events";
import { handleWebhook, isWebhookPath } from "./webhooks";
import { isSpamReferrer, requestFilter } from "./shield/shield";

export type CollectionMode = "private" | "product";

export interface Site {
  id: string;
  mode: CollectionMode;
  /** Origins allowed to send events, e.g. "https://example.com". Their http and www variants count too (isAllowedOrigin). */
  allowedOrigins: string[];
  /** The site's time zone (IANA). Private mode visitor ids rotate at its midnight. UTC when left out. */
  timezone?: string;
  /** The owner's exclusion rules (own visits, admin pages, countries, staging hosts). None when left out. */
  exclusions?: ExclusionMatcher;
}

/** One row as stored in the analytics database. Never contains the IP address. */
export interface EventRow {
  event_id: string;
  site_id: string;
  ts: string;
  /** Add-on events (web vitals, scroll depth) have their own types, see ADDON_EVENTS. */
  type: IncomingEvent["type"] | RevenueEventType | string;
  name: string;
  host: string;
  path: string;
  referrer: string;
  utm: Record<string, string>;
  country: string;
  /** The visitor's region (state, province) by name, e.g. "Maharashtra", or "" when unknown. */
  region: string;
  /** The visitor's city by name, e.g. "Mumbai", or "" when unknown. */
  city: string;
  device: string;
  browser: string;
  os: string;
  visitor_id: string;
  session_id: string;
  user_id: string;
  props: Record<string, unknown>;
}

export interface CollectorDeps {
  /** Looks up a site by its public project key. Throwing answers 503 so the client retries. */
  getSite(projectKey: string): Promise<Site | null>;
  /**
   * Looks up a site by its secret server key, shown as the revenue key (the raw key from the Authorization
   * header). Leave it out to turn POST /v1/revenue and /v1/server-events off. Throwing answers 503 so the caller retries.
   */
  getRevenueSite?(revenueKey: string): Promise<Pick<Site, "id" | "mode"> | null>;
  /**
   * Looks up a payment provider connection by the id in its webhook URL, with the opened signing
   * secret. Leave it out to turn /v1/webhooks off. Throwing answers 503 so the provider retries.
   */
  getRevenueWebhook?(webhookId: string): Promise<{ site: Pick<Site, "id" | "mode">; provider: string; signingSecret: string } | null>;
  /** Hands accepted rows to the queue. Throwing means "not accepted". */
  enqueue(rows: EventRow[]): Promise<void>;
  /** Secret for the cookieless visitor hash. Rotate by deploying a new value. */
  hashSecret: string;
  now?: () => Date;
  /**
   * Optional rate limit, called once per request before parsing. Return false to answer 429.
   * The ip is passed for limiting only; keep it in memory, never persist it.
   */
  allowRequest?(siteId: string, ip: string): boolean | Promise<boolean>;
  /**
   * Optional plan limit, called once per request after the rate limit. Return false to answer 402
   * (the workspace is past its hard cap). Omit on self-hosted builds, which have no limits.
   */
  allowCollection?(siteId: string): boolean | Promise<boolean>;
  /**
   * Optional: notes what happened to a known site's events (refusals, Product mode tags without ids), so its owner
   * hears about a tag that stopped counting. Must never throw or be slow (packages/sites createSignalRecorder).
   */
  signal?(siteId: string, signal: SiteSignal, detail?: string): Promise<void>;
  /**
   * Told about events left out of an accepted batch (invalid, or from another origin), so a site whose tag
   * sends something wrong shows up in the logs instead of quietly missing data. Never given the ip.
   */
  onRejected?(siteId: string, rejected: RejectedEvent[]): void;
}

const MAX_BODY_BYTES = 256 * 1024;
/** The longest text field the ingestion service stores (services/ingestd, maxText). */
const MAX_STORED_TEXT = 2048;
/** Longest region or city name kept. Real ones are far shorter. */
const MAX_PLACE = 128;

/**
 * Where the visitor is, as the hosting network worked it out from the connection: Cloudflare's `request.cf`
 * (country, region and city) and cf-ipcountry, or the x-logbeam-country / -region / -city headers a self-hosted proxy
 * sets. This code never reads the IP address for it. Region and city are kept only with a country, and "|"
 * is taken out of the names, because the reports join country, region and city with it.
 *
 * On Cloudflare (`request.cf` is there) only Cloudflare's own answer counts: the x-logbeam-* headers come from
 * whoever sent the request, so a visitor could otherwise pick their own country, and with it slip past a
 * country exclusion rule.
 */
export function visitorPlace(request: Request): { country: string; region: string; city: string } {
  const cf = (request as Request & { cf?: { country?: unknown; region?: unknown; city?: unknown } }).cf;
  const name = (v: unknown) => (typeof v === "string" ? v.replace(/\|/g, " ").trim().slice(0, MAX_PLACE) : "");
  const proxy = (header: string) => (cf ? "" : name(request.headers.get(`x-logbeam-${header}`)));
  const country = (cf ? name(cf.country) || name(request.headers.get("cf-ipcountry")) : proxy("country") || name(request.headers.get("cf-ipcountry"))).slice(0, 8);
  if (!country) return { country, region: "", city: "" };
  return { country, region: name(cf?.region) || proxy("region"), city: name(cf?.city) || proxy("city") };
}

function cors(origin: string | null, allowed: boolean): Record<string, string> {
  const h: Record<string, string> = { "access-control-allow-methods": "POST, OPTIONS", "access-control-allow-headers": "content-type, x-logbeam-key", "access-control-max-age": "86400", vary: "origin" };
  if (allowed && origin) h["access-control-allow-origin"] = origin;
  return h;
}

function json(status: number, body: unknown, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...extra } });
}

/**
 * POST /v1/events
 * Public project key in the x-logbeam-key header, or in ?key= (the browser script uses the query
 * string with a text/plain body so requests need no CORS preflight and work with sendBeacon). Body: { schema_version: 1, events: [...] }.
 * Returns 202 with { accepted, receipt_version } once the rows are queued.
 */
export async function handleCollect(request: Request, deps: CollectorDeps): Promise<Response> {
  const origin = request.headers.get("origin");
  const url = new URL(request.url);
  if (url.pathname === "/v1/revenue") return handleRevenue(request, deps);
  if (url.pathname === "/v1/server-events") return handleServerEvents(request, deps);
  if (isWebhookPath(url.pathname)) return handleWebhook(request, deps);
  if (url.pathname !== "/v1/events") return json(404, { error: "not_found" });

  const projectKey = request.headers.get("x-logbeam-key") ?? url.searchParams.get("key") ?? "";
  let site: Site | null = null;
  try {
    site = projectKey ? await deps.getSite(projectKey) : null;
  } catch {
    // Site lookup is down and nothing is cached: ask the client to retry rather than drop events.
    return json(503, { error: "site_lookup_unavailable" }, { "retry-after": "5" });
  }
  // An allowed origin's own variants (http for https, www for no www) count too: they are the same site, and an
  // owner must never be told to allow http for a site that is already allowed on https.
  const originAllowed = !!site && isAllowedOrigin(origin, site.allowedOrigins);
  // The owner running the site on their own machine (localhost, a private IP) unless they allowed it: never counted,
  // never warned about, and answered quietly so the local console stays clean.
  const devOrigin = !!site && !originAllowed && isDevOrigin(origin);

  if (request.method === "OPTIONS") {
    const ok = originAllowed || devOrigin;
    return new Response(null, { status: ok ? 204 : 403, headers: cors(origin, ok) });
  }
  if (request.method !== "POST") return json(405, { error: "method_not_allowed" });
  if (!site) return json(401, { error: "unknown_project_key" });
  const known = site;
  // A refusal the owner can fix (and must hear about): recorded for the site, then answered.
  const refuse = async (status: number, error: SiteSignal, extra: Record<string, unknown>, h: Record<string, string>, signal: SiteSignal = error) => {
    await deps.signal?.(known.id, signal);
    return json(status, { error, ...extra }, h);
  };
  if (devOrigin) return json(202, { accepted: 0, receipt_version: 1 }, cors(origin, true));
  if (!originAllowed) {
    // Only a browser page names a real origin; a request without one is not the owner's tag, so it is not noted.
    const refused = cleanOrigin(origin);
    if (refused) await deps.signal?.(known.id, "origin_not_allowed", refused);
    return json(403, { error: "origin_not_allowed" }, cors(origin, false));
  }

  const headers = cors(origin, true);
  const ua = request.headers.get("user-agent") ?? "";
  // Bots and data-center traffic get a quiet success so they do not retry, but nothing is stored (shield/shield.ts).
  const filtered = requestFilter(request, ua);
  if (filtered) return json(202, { accepted: 0, receipt_version: 1 }, headers);

  const ip = request.headers.get("cf-connecting-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "";
  const { country, region, city } = visitorPlace(request);
  // The owner's own rules: excluded senders get the same quiet success, before limits so they cost no quota.
  const exclusions = site.exclusions;
  if (exclusions && !exclusions.empty && exclusions.excludesSender({ ip, country })) return json(202, { accepted: 0, receipt_version: 1 }, headers);

  if (deps.allowRequest && !(await deps.allowRequest(site.id, ip))) {
    return json(429, { error: "rate_limited" }, { ...headers, "retry-after": "10" });
  }
  if (deps.allowCollection && !(await deps.allowCollection(site.id))) {
    return json(402, { error: "plan_limit_reached" }, headers);
  }

  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) return refuse(413, "payload_too_large", {}, headers);
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return refuse(400, "invalid_json", {}, headers);
  }
  const batch = partitionBatch(parsed);
  if (!batch.ok) return refuse(400, "invalid_batch", { detail: batch.error }, headers);
  const rejected = [...batch.value.rejected];

  const now = (deps.now ?? (() => new Date()))();

  const device = parseUserAgent(ua);
  const rows: EventRow[] = [];
  // Product mode: whether this tag sends visitor ids, so the owner can be told when it still needs data-mode="product".
  let withIds = 0;
  let withoutIds = 0;
  for (const { index, event: e } of batch.value.events) {
    const clean = sanitizeUrl(e.url);
    // The event must belong to the origin that sent it. Another origin's event is left out, never stored.
    if (new URL(e.url).origin !== origin) {
      rejected.push({ index, error: "url_origin_mismatch" });
      continue;
    }
    // A site's mode can change after its tag went live, so a tag never loses visits for sending the other mode's shape:
    // - Private mode stores no ids. A tag still set to data-mode="product" sends them: the ids are ignored, the visit
    //   counts with the cookieless daily id, and an identify (which only links ids) is skipped.
    // - Product mode uses the id the script keeps in the browser. A tag without data-mode="product" sends none: those
    //   visits count with the cookieless daily id, and an identify without an id has nothing to link, so it is skipped.
    const clientIds = site.mode === "product" && !!e.anonymous_id;
    if (e.type === "identify" && !clientIds) continue;
    if (exclusions && !exclusions.empty && exclusions.excludesPage({ path: clean.path, host: clean.host })) continue;
    const referrerHost = e.referrer ? externalReferrerHost(e.referrer, clean.host) : "";
    // Referrer spam: fake visits that advertise a domain in the Sources report. Skipped quietly.
    if (isSpamReferrer(referrerHost)) continue;
    // One name per source ("www.google.co.in" -> "google.com", Android app ids -> their site).
    const referrer = canonicalReferrerHost(referrerHost);
    if (site.mode === "product") {
      if (e.anonymous_id) withIds++;
      else withoutIds++;
    }
    const visitor = clientIds ? e.anonymous_id! : await privateVisitorId(deps.hashSecret, site.id, ip, ua, now, site.timezone);
    rows.push({
      event_id: e.event_id,
      site_id: site.id,
      ts: now.toISOString(),
      // Add-on measurements come through as events but are stored apart, so no traffic report or quota counts them.
      type: e.type === "event" && e.name && Object.hasOwn(ADDON_EVENTS, e.name) ? ADDON_EVENTS[e.name]!.type : e.type,
      name: e.type === "event" ? (e.name ?? "") : e.type === "pageview" ? "page_view" : "identify",
      host: clean.host,
      // The ingestion service refuses text over 2,048 bytes, and would refuse every row of the request with it.
      // A path that long is a generated one; its first 2,048 characters still group it (percent-encoded, so ASCII).
      path: clean.path.slice(0, MAX_STORED_TEXT),
      referrer,
      utm: clean.utm,
      country,
      region,
      city,
      ...device,
      visitor_id: visitor,
      session_id: clientIds ? (e.session_id ?? "") : "",
      user_id: clientIds ? (e.user_id ?? "") : "",
      props: e.props ?? {},
    });
  }

  if (withoutIds > 0) await deps.signal?.(site.id, "ids_missing");
  else if (withIds > 0) await deps.signal?.(site.id, "ids_present");

  // In the order the site sent them, so the reasons read alongside the batch.
  const reasons = rejected.sort((a, b) => a.index - b.index);
  if (reasons.length > 0) deps.onRejected?.(site.id, reasons);
  const receipt = (accepted: number) => ({ accepted, receipt_version: 1, ...(reasons.length ? { rejected: reasons } : {}) });
  // Every event was refused: nothing to keep, and the sender should hear why.
  // Only this counts as a refusal for site health: a batch that still keeps some events is not losing the site's visits.
  if (reasons.length === batch.value.events.length + batch.value.rejected.length) {
    const signal: SiteSignal = reasons.length > 0 && reasons.every((r) => r.error === "url_origin_mismatch") ? "url_origin_mismatch" : "invalid_batch";
    return refuse(400, "invalid_batch", { detail: reasons[0]?.error ?? "no valid events", rejected: reasons }, headers, signal);
  }

  if (rows.length === 0) return json(202, receipt(0), headers);
  try {
    await deps.enqueue(rows);
  } catch {
    return json(503, { error: "queue_unavailable" }, { ...headers, "retry-after": "5" });
  }
  return json(202, receipt(rows.length), headers);
}

/** Referrer hostname, or "" when it is missing, malformed or the site itself (internal navigation). */
function externalReferrerHost(ref: string, siteHost: string): string {
  try {
    // Apps send "android-app://<package id>", whose host is the app's id.
    const host = new URL(ref).hostname;
    return sameSiteHost(host, siteHost) ? "" : host;
  } catch {
    return "";
  }
}
