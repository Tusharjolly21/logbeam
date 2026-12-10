import type { DateRange } from "../range";
import type { Filter } from "../stats/filters";
import { buildExport, exportFileName, type ExportStats } from "./report";
import { zip } from "./zip";

export interface ExportRequest {
  userId: string | null;
  siteId: string;
  /** The site's domain when the signed-in user can read it, else null. */
  findSite: (siteId: string) => Promise<{ id: string; domain: string; timezone: string } | null>;
  /** The site when anyone may export it without an account (the public demo), else null. */
  publicSite?: { id: string; domain: string; timezone: string } | null;
  stats: () => ExportStats;
  /** The range in the site's time zone, once the site is known. */
  range: (timeZone: string) => DateRange;
  filters: readonly Filter[];
  now: Date;
}

/** GET export: a ZIP of the overview's reports as CSV. 401 signed out, 404 for sites the user cannot read; the public demo is open to all. */
export async function handleExport(req: ExportRequest): Promise<Response> {
  const open = req.publicSite ?? null;
  if (!open && !req.userId) return Response.json({ error: "unauthorized" }, { status: 401 });
  const site = open ?? (await req.findSite(req.siteId));
  if (!site) return Response.json({ error: "not_found" }, { status: 404 });
  const range = req.range(site.timezone);
  let files;
  try {
    files = await buildExport(req.stats(), { siteId: site.id, domain: site.domain, range, filters: req.filters, now: req.now });
  } catch (err) {
    console.error("export failed", err);
    return Response.json({ error: "unavailable" }, { status: 503 });
  }
  const body = zip(files, req.now);
  return new Response(body, {
    headers: {
      "content-type": "application/zip",
      "content-disposition": `attachment; filename="${exportFileName(site.domain, range)}"`,
      "cache-control": "no-store",
    },
  });
}
