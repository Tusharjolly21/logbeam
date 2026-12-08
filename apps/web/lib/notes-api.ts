import { permissions, type AnalyticsWriter, type Authenticator, type Logger, type RateLimiter } from "@logbeam/mcp";

export const MAX_NOTES_BODY_BYTES = 4 * 1024;

export interface NotesApiDeps {
  auth: Authenticator;
  writer: Pick<AnalyticsWriter, "addNote">;
  limiter: RateLimiter;
  logger?: Logger;
}

const json = (status: number, body: Record<string, unknown>, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...headers } });

const bearer = (req: Request) => /^Bearer\s+(\S+)\s*$/i.exec(req.headers.get("authorization") ?? "")?.[1] ?? null;

/**
 * POST /api/v1/notes: pins a note to a day of a site's charts, for deploy pipelines and scripts.
 * Body: {"text": "...", "site_id"?: "...", "day"?: "YYYY-MM-DD"}. site_id may be left out when the
 * token has one site; day defaults to today in the site's time zone. Sending the same note again answers 200 with the
 * existing one, so a retried pipeline step never adds it twice. It can only add notes.
 */
export function createNotesApi({ auth, writer, limiter, logger = console }: NotesApiDeps): (req: Request) => Promise<Response> {
  return async (req) => {
    if (req.method !== "POST") return json(405, { error: "Send notes with POST." }, { allow: "POST" });

    const token = bearer(req);
    const principal = token ? await auth.verify(token) : null;
    if (!principal) {
      return json(401, { error: "Missing or invalid access token. Create one in LogBeam under Settings, AI access." }, { "www-authenticate": 'Bearer realm="LogBeam", error="invalid_token"' });
    }
    if (!permissions(principal.scopes).notes) {
      return json(403, { error: "This token cannot add notes. Create a token that can add notes." }, { "www-authenticate": 'Bearer error="insufficient_scope"' });
    }
    const wait = limiter.hit(principal.tokenId);
    if (wait > 0) return json(429, { error: "Too many requests. Retry shortly." }, { "retry-after": String(wait) });

    if (Number(req.headers.get("content-length") ?? 0) > MAX_NOTES_BODY_BYTES) return json(413, { error: "Request body too large." });
    const raw = await req.text();
    if (raw.length > MAX_NOTES_BODY_BYTES) return json(413, { error: "Request body too large." });
    let body: unknown;
    try {
      body = JSON.parse(raw);
    } catch {
      return json(400, { error: 'Send JSON like {"text": "Deployed v2.3"}.' });
    }
    if (typeof body !== "object" || body === null || Array.isArray(body)) return json(400, { error: 'Send JSON like {"text": "Deployed v2.3"}.' });
    const { site_id, text, day } = body as Record<string, unknown>;

    const only = principal.siteIds.length === 1 ? principal.siteIds[0] : undefined;
    const siteId = site_id === undefined ? only : site_id;
    if (siteId === undefined) return json(400, { error: "This token has more than one site. Pass site_id." });
    if (typeof siteId !== "string" || !principal.siteIds.includes(siteId)) return json(404, { error: "Site not found, or this token has no access to it." });
    if (typeof text !== "string") return json(400, { error: "Pass the note as text." });
    if (day !== undefined && typeof day !== "string") return json(400, { error: "Pass day as YYYY-MM-DD." });

    try {
      const r = await writer.addNote(siteId, { text, day });
      if (!r.ok) return json(400, { error: r.error });
      const { note, existed } = r.value;
      return json(existed ? 200 : 201, { note: { id: note.id, site_id: siteId, day: note.day, text: note.text }, created: !existed });
    } catch (err) {
      logger.error("notes api failed", { tokenId: principal.tokenId, siteId, error: String(err) });
      return json(500, { error: "LogBeam could not save the note right now. Try again in a moment." });
    }
  };
}
