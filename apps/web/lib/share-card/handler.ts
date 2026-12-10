import type { DateRange } from "../range";
import type { EngagementStats, StatsSource } from "../stats/types";
import { loadShotInput } from "./load";
import { buildShot, type CardShot } from "./model";
import { HEADLINE_HEADER, parseShareOptions, shareFileName, type ShareSize } from "./options";

export interface ShareSite {
  id: string;
  name: string;
  domain: string;
  timezone: string;
}

export interface ShareImageRequest {
  userId: string | null;
  siteId: string;
  /** The site when the signed-in user can read it, else null. */
  findSite: (siteId: string) => Promise<ShareSite | null>;
  /** The site when anyone may read it without an account (the public demo), else null. */
  publicSite?: ShareSite | null;
  stats: () => StatsSource & EngagementStats;
  query: Readonly<Record<string, string | undefined>>;
  range: (timeZone: string) => DateRange;
  now: Date;
  /** Draws the shot as a PNG response at the size asked for. */
  render: (shot: CardShot, size: ShareSize) => Promise<Response>;
}

/**
 * GET share image: one dashboard card as a branded PNG. 400 for a card it does not know, 401 signed out, 404 for a
 * site the user cannot read (the public demo is open to all), 503 when the numbers cannot be read. `download=1`
 * asks the browser to save it under a readable name. Private: it carries the site's numbers.
 */
export async function handleShareImage(req: ShareImageRequest): Promise<Response> {
  const options = parseShareOptions(req.query);
  if (!options) return Response.json({ error: "unknown_card" }, { status: 400 });
  const open = req.publicSite ?? null;
  if (!open && !req.userId) return Response.json({ error: "unauthorized" }, { status: 401 });
  const site = open ?? (await req.findSite(req.siteId));
  if (!site) return Response.json({ error: "not_found" }, { status: 404 });
  let shot: CardShot;
  try {
    shot = buildShot(await loadShotInput(req.stats(), site, options, req.range(site.timezone), req.now));
  } catch (err) {
    console.error("share image query failed", err);
    return Response.json({ error: "unavailable" }, { status: 503 });
  }
  const image = await req.render(shot, options.size);
  const headers = new Headers(image.headers);
  headers.set("content-type", "image/png");
  headers.set("cache-control", "private, max-age=60");
  // The sentence the image leads with, for the text of a post (URI-encoded: headers are ASCII).
  headers.set(HEADLINE_HEADER, encodeURIComponent(shot.headline));
  if (req.query.download === "1") headers.set("content-disposition", `attachment; filename="${shareFileName(site.domain, shot.section.title, shot.range)}"`);
  return new Response(image.body, { status: 200, headers });
}
