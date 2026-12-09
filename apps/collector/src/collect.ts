import {
  ADDON_EVENTS,
  canonicalReferrerHost,
  parseUserAgent,
  privateVisitorId,
  sameSiteHost,
  sanitizeUrl,
  validateBatch,
  type IncomingEvent,
  type RevenueEventType,
} from "@logbeam/shared";
import { cleanOrigin, type ExclusionMatcher, type SiteSignal } from "@logbeam/sites";
import { handleRevenue } from "./revenue";
import { handleServerEvents } from "./server-events";
import { handleWebhook, isWebhookPath } from "./webhooks";
import { isSpamReferrer, requestFilter } from "./shield/shield";

export type CollectionMode = "private" | "product";

export interface Site {
  id: string;
  mode: CollectionMode;
  /** Exact origins allowed to send events, e.g. "https://example.com". */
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
}

const MAX_BODY_BYTES = 256 * 1024;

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
  const originAllowed = !!site && !!origin && site.allowedOrigins.includes(origin);

  if (request.method === "OPTIONS") {
    return new Response(null, { status: originAllowed ? 204 : 403, headers: cors(origin, originAllowed) });
  }
  if (request.method !== "POST") return json(405, { error: "method_not_allowed" });
  if (!site) return json(401, { error: "unknown_project_key" });
  const known = site;
  // A refusal the owner can fix (and must hear about): recorded for the site, then answered.
  const refuse = async (status: number, error: SiteSignal, extra: Record<string, unknown>, h: Record<string, string>) => {
    await deps.signal?.(known.id, error);
    return json(status, { error, ...extra }, h);
  };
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
  const country = request.headers.get("x-logbeam-country") ?? request.headers.get("cf-ipcountry") ?? "";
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
  const batch = validateBatch(parsed);
  if (!batch.ok) return refuse(400, "invalid_batch", { detail: batch.error }, headers);

  const now = (deps.now ?? (() => new Date()))();

  const device = parseUserAgent(ua);
  const rows: EventRow[] = [];
  // Product mode: whether this tag sends visitor ids, so the owner can be told when it still needs data-mode="product".
  let withIds = 0;
  let withoutIds = 0;
  for (const e of batch.value.events) {
    if (site.mode === "private" && (e.type === "identify" || e.user_id || e.anonymous_id)) {
      return refuse(400, "not_allowed_in_private_mode", { detail: "identify and client ids need product mode" }, headers);
    }
    const clean = sanitizeUrl(e.url);
    // The event must belong to the origin that sent it.
    if (`${new URL(e.url).origin}` !== origin) return refuse(400, "url_origin_mismatch", {}, headers);
    if (exclusions && !exclusions.empty && exclusions.excludesPage({ path: clean.path, host: clean.host })) continue;
    const referrerHost = e.referrer ? externalReferrerHost(e.referrer, clean.host) : "";
    // Referrer spam: fake visits that advertise a domain in the Sources report. Skipped quietly.
    if (isSpamReferrer(referrerHost)) continue;
    // One name per source ("www.google.co.in" -> "google.com", Android app ids -> their site).
    const referrer = canonicalReferrerHost(referrerHost);
    // Product mode uses the id the script keeps in the browser. A tag still installed without data-mode="product"
    // (the site was switched to Product mode later) sends none: those visits are counted with the cookieless daily
    // id, as in Private mode, instead of being lost. An identify without an id has nothing to link, so it is skipped.
    if (site.mode === "product") {
      if (e.anonymous_id) withIds++;
      else withoutIds++;
    }
    if (site.mode === "product" && !e.anonymous_id && e.type === "identify") continue;
    const visitor =
      site.mode === "product" && e.anonymous_id
        ? e.anonymous_id
        : await privateVisitorId(deps.hashSecret, site.id, ip, ua, now, site.timezone);
    rows.push({
      event_id: e.event_id,
      site_id: site.id,
      ts: now.toISOString(),
      // Add-on measurements come through as events but are stored apart, so no traffic report or quota counts them.
      type: e.type === "event" && e.name && Object.hasOwn(ADDON_EVENTS, e.name) ? ADDON_EVENTS[e.name]!.type : e.type,
      name: e.type === "event" ? (e.name ?? "") : e.type === "pageview" ? "page_view" : "identify",
      host: clean.host,
      path: clean.path,
      referrer,
      utm: clean.utm,
      country,
      ...device,
      visitor_id: visitor,
      session_id: e.session_id ?? "",
      user_id: e.user_id ?? "",
      props: e.props ?? {},
    });
  }

  if (withoutIds > 0) await deps.signal?.(site.id, "ids_missing");
  else if (withIds > 0) await deps.signal?.(site.id, "ids_present");

  if (rows.length === 0) return json(202, { accepted: 0, receipt_version: 1 }, headers);
  try {
    await deps.enqueue(rows);
  } catch {
    return json(503, { error: "queue_unavailable" }, { ...headers, "retry-after": "5" });
  }
  return json(202, { accepted: rows.length, receipt_version: 1 }, headers);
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
