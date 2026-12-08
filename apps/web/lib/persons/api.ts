import { permissions, type Authenticator, type Logger, type RateLimiter } from "@logbeam/mcp";
import { MAX_PERSON_EVENTS, MAX_PERSON_LIST, MAX_SEARCH_LENGTH, type Person, type PersonEvent, type PersonStore, type PersonSummary } from "./types";

export interface PersonsApiDeps {
  auth: Authenticator;
  store: PersonStore;
  limiter: RateLimiter;
  logger?: Logger;
}

const json = (status: number, body: Record<string, unknown>, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...headers } });
const bearer = (req: Request) => /^Bearer\s+(\S+)\s*$/i.exec(req.headers.get("authorization") ?? "")?.[1] ?? null;

const summaryView = (p: PersonSummary) => ({ person_id: p.personId, first_seen: p.firstSeen, last_seen: p.lastSeen, device_count: p.deviceCount });

const personView = (p: Person) => ({
  ...summaryView(p),
  properties: p.properties,
  devices: p.devices.map((d) => ({ visitor_id: d.visitorId, first_seen: d.firstSeen, last_seen: d.lastSeen })),
  activity: { pageviews: p.activity.pageviews, events: p.activity.events, first_event: p.activity.firstEvent, last_event: p.activity.lastEvent },
});

const eventView = (e: PersonEvent) => ({
  id: e.id,
  ts: e.ts,
  type: e.type,
  name: e.name,
  visitor_id: e.visitorId,
  host: e.host,
  path: e.path,
  referrer: e.referrer,
  country: e.country,
  device: e.device,
  browser: e.browser,
  os: e.os,
  props: e.props,
});

/** A whole number in [min, max], the fallback when absent, or null when present but not one. */
function int(raw: string | null, fallback: number, min: number, max: number): number | null {
  if (raw === null) return fallback;
  if (!/^\d{1,9}$/.test(raw)) return null;
  const n = Number(raw);
  return n >= min && n <= max ? n : null;
}

const ID_MAX = 128;

/**
 * /api/v1/persons and /api/v1/persons/{person_id}: the people identify() linked (lib/persons/types.ts).
 * Tokens that can read; site_id may be left out when the token has one site.
 * - GET /api/v1/persons?search=&limit=&offset=: people most recently active first, with has_more.
 *   ?visitor_id= instead answers the one person an anonymous id belongs to (or none).
 * - GET /api/v1/persons/{person_id}?events_limit=&events_offset=: the person's traits, devices and activity,
 *   and their page views and custom events from every device, newest first.
 */
export function createPersonsApi({ auth, store, limiter, logger = console }: PersonsApiDeps): (req: Request, personId?: string) => Promise<Response> {
  return async (req, personId) => {
    if (req.method !== "GET") return json(405, { error: "Use GET." }, { allow: "GET" });
    const token = bearer(req);
    const principal = token ? await auth.verify(token) : null;
    if (!principal) return json(401, { error: "Missing or invalid access token. Create one in LogBeam under Settings, AI access." }, { "www-authenticate": 'Bearer realm="LogBeam", error="invalid_token"' });
    if (!permissions(principal.scopes).read) return json(403, { error: "This token cannot read data. Create a token that can read data." }, { "www-authenticate": 'Bearer error="insufficient_scope"' });
    const wait = limiter.hit(principal.tokenId);
    if (wait > 0) return json(429, { error: "Too many requests. Retry shortly." }, { "retry-after": String(wait) });

    const q = new URL(req.url).searchParams;
    const given = q.get("site_id");
    const siteId = given ?? (principal.siteIds.length === 1 ? principal.siteIds[0] : undefined);
    if (siteId === undefined) return json(400, { error: "This token has more than one site. Pass site_id." });
    if (!principal.siteIds.includes(siteId)) return json(404, { error: "Site not found, or this token has no access to it." });

    try {
      if (personId !== undefined) {
        if (personId.length === 0 || personId.length > ID_MAX) return json(404, { error: "No person with that user id on this site." });
        const limit = int(q.get("events_limit"), 50, 0, MAX_PERSON_EVENTS);
        const offset = int(q.get("events_offset"), 0, 0, 1_000_000);
        if (limit === null || offset === null) return json(400, { error: `events_limit must be 0 to ${MAX_PERSON_EVENTS}, and events_offset a whole number.` });
        const person = await store.get(siteId, personId);
        if (!person) return json(404, { error: "No person with that user id on this site." });
        const events = limit > 0 ? await store.events(siteId, personId, limit + 1, offset) : [];
        return json(200, { person: personView(person), events: events.slice(0, limit).map(eventView), has_more_events: events.length > limit });
      }

      const visitorId = q.get("visitor_id");
      if (visitorId !== null) {
        if (visitorId.length === 0 || visitorId.length > ID_MAX) return json(400, { error: `visitor_id must be 1 to ${ID_MAX} characters.` });
        const owner = await store.personOf(siteId, visitorId);
        const person = owner ? await store.get(siteId, owner) : null;
        return json(200, { persons: person ? [summaryView(person)] : [], has_more: false });
      }

      const search = q.get("search")?.trim() || undefined;
      if (search && search.length > MAX_SEARCH_LENGTH) return json(400, { error: `search can be at most ${MAX_SEARCH_LENGTH} characters.` });
      const limit = int(q.get("limit"), 25, 1, MAX_PERSON_LIST);
      const offset = int(q.get("offset"), 0, 0, 1_000_000);
      if (limit === null || offset === null) return json(400, { error: `limit must be 1 to ${MAX_PERSON_LIST}, and offset a whole number.` });
      const rows = await store.list(siteId, { search, limit: limit + 1, offset });
      return json(200, { persons: rows.slice(0, limit).map(summaryView), has_more: rows.length > limit });
    } catch (err) {
      logger.error("persons api failed", { tokenId: principal.tokenId, siteId, error: String(err) });
      return json(500, { error: "LogBeam could not read people right now. Try again in a moment." });
    }
  };
}
