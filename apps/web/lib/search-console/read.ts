import "server-only";
import { isPublicDemo } from "../demo/public-demo";
import { demoSearchAnalytics } from "./demo";
import { searchConsole } from "./index";
import type { DateRange } from "../range";
import { loadGoogleAiSummary, type GoogleAiState } from "./load";
import type { SearchAnalytics } from "./types";

/** Where a site's Search report stands: ready to read, or the step that is missing. */
export type SearchSource =
  | { kind: "ready"; source: SearchAnalytics; property: string; demo: boolean }
  | { kind: "unavailable" }
  | { kind: "not_connected" }
  | { kind: "pick" }
  | { kind: "broken"; reason: string };

/** The public demo reads sample numbers; every other site reads its own connected property, live from Google. */
export async function searchSourceFor(siteId: string): Promise<SearchSource> {
  if (isPublicDemo(siteId)) return { kind: "ready", source: demoSearchAnalytics(), property: "sc-domain:example.com", demo: true };
  const service = searchConsole();
  if (service.availability !== "ready") return { kind: "unavailable" };
  const a = await service.analytics(siteId);
  if (a.ok) return { kind: "ready", source: a.value.source, property: a.value.connection.property!, demo: false };
  if (a.reason === "broken") return { kind: "broken", reason: a.error };
  if (a.reason === "unavailable") return { kind: "unavailable" };
  // Not connected, or connected without a property yet.
  const c = await service.get(siteId);
  return c && !c.property ? { kind: "pick" } : { kind: "not_connected" };
}

/**
 * The AI search page's Google card: AI answers in brief when Search Console is connected, the step that is missing
 * when it is not, and nothing at all when Google is not set up on this install or did not answer (the page works
 * without it).
 */
export async function googleAiStateFor(siteId: string, range: DateRange, previous: DateRange): Promise<GoogleAiState | null> {
  try {
    const source = await searchSourceFor(siteId);
    if (source.kind === "unavailable") return null;
    if (source.kind !== "ready") return { kind: source.kind };
    return { kind: "ready", summary: await loadGoogleAiSummary(source.source, range, previous) };
  } catch (e) {
    console.error("Search Console AI summary failed", e instanceof Error ? e.message : e);
    return null;
  }
}
