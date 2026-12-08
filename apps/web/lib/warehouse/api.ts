import { permissions, type Authenticator, type Logger, type RateLimiter } from "@logbeam/mcp";
import type { SecretBox } from "@logbeam/sites";
import { describe, parseDestination } from "./destination";
import type { WarehouseExport, WarehouseStore } from "./types";
import { cleanError, type FileWriter } from "./writer";

export const MAX_EXPORT_BODY_BYTES = 4 * 1024;

export interface WarehouseApiDeps {
  auth: Authenticator;
  store: Pick<WarehouseStore, "get" | "save">;
  writer: FileWriter;
  /** Seals the secret access key. Null when LOGBEAM_SECRETS_KEY is not set: exports cannot be set up. */
  box: SecretBox | null;
  limiter: RateLimiter;
  logger?: Logger;
}

const json = (status: number, body: Record<string, unknown>, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...headers } });
const bearer = (req: Request) => /^Bearer\s+(\S+)\s*$/i.exec(req.headers.get("authorization") ?? "")?.[1] ?? null;

/** What the API shows of an export: never the secret, and the key id's last 4 characters only. */
const view = (e: WarehouseExport) => ({
  site_id: e.siteId,
  provider: e.provider,
  bucket: e.bucket,
  prefix: e.prefix,
  format: e.format,
  destination: describe(e),
  access_key_id: `…${e.accessKeyId.slice(-4)}`,
  created_at: e.createdAt.toISOString(),
  last_exported_day: e.lastExportedDay,
  last_run_at: e.lastRunAt?.toISOString() ?? null,
  last_error: e.lastError,
});

/**
 * /api/v1/exports: a site's nightly warehouse export (lib/warehouse/types.ts).
 * - GET ?site_id=: the export, or null. Tokens that can read.
 * - POST {"provider": "r2" | "s3" | "gcs", "account_id"?, "region"?, "bucket", "prefix"?, "format"?: "parquet" | "jsonl",
 *   "access_key_id", "secret_access_key", "site_id"?}: sets it up or replaces it, after writing a small check file
 *   with the keys. Tokens that can make changes. Like every token API it cannot delete.
 */
export function createWarehouseApi({ auth, store, writer, box, limiter, logger = console }: WarehouseApiDeps): (req: Request) => Promise<Response> {
  return async (req) => {
    if (req.method !== "GET" && req.method !== "POST") return json(405, { error: "Use GET to read the export or POST to set it up." }, { allow: "GET, POST" });
    const token = bearer(req);
    const principal = token ? await auth.verify(token) : null;
    if (!principal) return json(401, { error: "Missing or invalid access token. Create one in LogBeam under Settings, AI access." }, { "www-authenticate": 'Bearer realm="LogBeam", error="invalid_token"' });
    const can = permissions(principal.scopes);
    if (req.method === "GET" ? !can.read : !can.write) {
      const need = req.method === "GET" ? "read data" : "make changes";
      return json(403, { error: `This token cannot ${need}. Create a token that can ${need}.` }, { "www-authenticate": 'Bearer error="insufficient_scope"' });
    }
    const wait = limiter.hit(principal.tokenId);
    if (wait > 0) return json(429, { error: "Too many requests. Retry shortly." }, { "retry-after": String(wait) });

    let body: Record<string, unknown> = {};
    if (req.method === "POST") {
      if (Number(req.headers.get("content-length") ?? 0) > MAX_EXPORT_BODY_BYTES) return json(413, { error: "Request body too large." });
      const raw = await req.text();
      if (raw.length > MAX_EXPORT_BODY_BYTES) return json(413, { error: "Request body too large." });
      let parsed: unknown = null;
      try {
        parsed = JSON.parse(raw);
      } catch {
        // answered below
      }
      if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return json(400, { error: 'Send JSON like {"provider": "r2", "account_id": "...", "bucket": "...", "access_key_id": "...", "secret_access_key": "..."}.' });
      body = parsed as Record<string, unknown>;
    }

    const given = req.method === "POST" ? body.site_id : (new URL(req.url).searchParams.get("site_id") ?? undefined);
    const siteId = given === undefined ? (principal.siteIds.length === 1 ? principal.siteIds[0] : undefined) : given;
    if (siteId === undefined) return json(400, { error: "This token has more than one site. Pass site_id." });
    if (typeof siteId !== "string" || !principal.siteIds.includes(siteId)) return json(404, { error: "Site not found, or this token has no access to it." });

    if (req.method === "GET") {
      try {
        const e = await store.get(siteId);
        return json(200, { export: e ? view(e) : null });
      } catch (err) {
        logger.error("warehouse api failed", { tokenId: principal.tokenId, siteId, error: String(err) });
        return json(500, { error: "LogBeam could not read the export right now. Try again in a moment." });
      }
    }

    const parsed = parseDestination(body);
    if (!parsed.ok) return json(400, { error: parsed.error });
    if (!box) return json(400, { error: "Warehouse export needs LOGBEAM_SECRETS_KEY on this server." });
    const { secretAccessKey, ...destination } = parsed.value;
    try {
      await writer.check(destination, secretAccessKey);
    } catch (err) {
      return json(400, { error: `LogBeam could not write to ${describe(destination)} with these keys: ${cleanError(err, secretAccessKey, destination.accessKeyId)}` });
    }
    try {
      return json(200, { export: view(await store.save(siteId, destination, box.seal(secretAccessKey))) });
    } catch (err) {
      logger.error("warehouse api failed", { tokenId: principal.tokenId, siteId, error: String(err) });
      return json(500, { error: "LogBeam could not save the export right now. Try again in a moment." });
    }
  };
}
