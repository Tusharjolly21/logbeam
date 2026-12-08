import type { Role } from "@logbeam/auth";
import { exportSubject, parseSubject } from "./service";
import type { PrivacyStore } from "./types";

export interface PrivacyExportInput {
  /** The signed-in user's role in the current workspace, or null when signed out. */
  role: Role | null;
  siteId: string;
  /** The site when it belongs to the current workspace. */
  findSite: (siteId: string) => Promise<{ id: string } | null>;
  store: () => PrivacyStore;
  query: URLSearchParams;
  now: Date;
  logger?: { error(msg: string, meta?: Record<string, unknown>): void };
}

const json = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

/**
 * GET /api/sites/<siteId>/privacy/export?kind=user|visitor&id=…: a JSON file of everything stored about one
 * person or anonymous visitor, to hand them on request. Owners and admins only: it is personal data.
 */
export async function handlePrivacyExport({ role, siteId, findSite, store, query, now, logger = console }: PrivacyExportInput): Promise<Response> {
  if (!role) return json(401, { error: "Sign in first." });
  if (role === "viewer") return json(403, { error: "Only owners and admins can export a person's data." });
  const site = await findSite(siteId);
  if (!site) return json(404, { error: "Site not found." });
  const subject = parseSubject(query.get("kind"), query.get("id"));
  if (!subject) return json(400, { error: "Pass kind=user with your user id, or kind=visitor with an anonymous id, up to 128 characters." });
  try {
    const doc = await exportSubject(store(), site.id, subject, now);
    const file = `logbeam-${subject.kind}-${subject.id.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 60)}.json`;
    return new Response(JSON.stringify(doc, null, 2), {
      status: 200,
      headers: { "content-type": "application/json; charset=utf-8", "content-disposition": `attachment; filename="${file}"`, "cache-control": "no-store" },
    });
  } catch (err) {
    logger.error("privacy export failed", { siteId: site.id, kind: subject.kind, error: String(err) });
    return json(500, { error: "LogBeam could not read this data right now. Try again in a moment." });
  }
}
