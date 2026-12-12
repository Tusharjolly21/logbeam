import { compileExclusions, type Exclusion } from "@logbeam/sites";

/** Who is looking at the Realtime page, as the web server sees the request. */
export interface Viewer {
  /** The viewer's address ("" or "unknown" when there is none). Compared in memory only, never stored. */
  ip: string;
  /** Two-letter country code from the hosting network, "" when unknown. */
  country: string;
}

/**
 * Whether the site's Excluded traffic rules leave out the person viewing the page, the same check the
 * collector makes before it stores a visit. Realtime then says so, because another analytics tool
 * (Vercel, Google Analytics) still shows the owner as a live visitor and LogBeam showing one fewer
 * otherwise reads as missing data.
 */
export function viewerIsExcluded(rules: readonly Exclusion[], viewer: Viewer): boolean {
  if (rules.length === 0) return false;
  const ip = viewer.ip === "unknown" ? "" : viewer.ip.trim();
  return compileExclusions(rules).excludesSender({ ip, country: viewer.country.trim() });
}
