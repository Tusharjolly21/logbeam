import type { GoogleSearchReport, SearchFiguresRow } from "@logbeam/mcp";
import type { DateRange } from "../range";
import { loadSearchReport } from "./load";
import type { SearchSource } from "./read";
import type { SearchRowView } from "./report";
import { GoogleApiError } from "./types";

const top = (rows: SearchRowView[], limit: number): SearchFiguresRow[] => rows.slice(0, limit).map(({ key, clicks, impressions, ctr, position }) => ({ key, clicks, impressions, ctr, position }));

/**
 * The Search report for AI assistants (MCP and the Stats API): the same figures as the dashboard's Google search
 * page, or the step that is missing. Access Google removed while reading reads as "needs reconnecting".
 */
export async function googleSearchReport(source: SearchSource, range: DateRange, previous: DateRange, limit: number): Promise<GoogleSearchReport> {
  switch (source.kind) {
    case "unavailable":
      return { status: "not_available" };
    case "not_connected":
      return { status: "not_connected" };
    case "pick":
      return { status: "choose_property" };
    case "broken":
      return { status: "needs_reconnecting" };
  }
  try {
    const r = await loadSearchReport(source.source, range, previous);
    return {
      status: "connected",
      property: source.property,
      days: r.days,
      previousDays: r.previousDays,
      totals: r.all.totals,
      previous: r.all.previous,
      ai: r.ai && { totals: r.ai.totals, previous: r.ai.previous, pages: top(r.ai.pages, limit), partial: r.ai.partial },
      queries: top(r.all.queries, limit),
      pages: top(r.all.pages, limit),
      countries: top(r.all.countries, limit),
      devices: top(r.all.devices, limit),
      incompleteFrom: r.incompleteFrom,
    };
  } catch (e) {
    if (e instanceof GoogleApiError && e.kind === "revoked") return { status: "needs_reconnecting" };
    throw e;
  }
}
