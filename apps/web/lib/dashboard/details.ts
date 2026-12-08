import type { Row } from "../stats/types";
import type { Panel, PanelTab } from "./panels";
import { PANELS } from "./panels";

/** Most rows the "View all" list loads. Past this it says it shows only the top ones. */
export const DETAILS_LIMIT = 500;

/** Rows a report card shows before offering "View all". */
export const CARD_LIMIT = 10;

/** Query parameter that opens the full list of one breakdown, e.g. `?details=source`. */
export const DETAILS_PARAM = "details";

/** The panel and tab whose full list `?details=` asks for, or null when it names none of them. */
export function parseDetails(query: Record<string, string | undefined>, panels: readonly Panel[] = PANELS): { panel: Panel; tab: PanelTab } | null {
  const wanted = query[DETAILS_PARAM];
  if (!wanted) return null;
  for (const panel of panels) {
    const tab = panel.tabs.find((t) => t.dimension === wanted);
    if (tab) return { panel, tab };
  }
  return null;
}

export interface DetailRow extends Row {
  /** Share of all visitors in the period, 0 to 100, one decimal. Pages can add up to more than 100. */
  percent: number;
}

/**
 * Adds each row's share of the period's visitors. `total` is the period's unique visitors (the
 * KPI); when it is 0 every share is 0.
 */
export function withShares(rows: readonly Row[], total: number): DetailRow[] {
  return rows.map((r) => ({ ...r, percent: total > 0 ? Math.round((r.visitors / total) * 1000) / 10 : 0 }));
}

/** Rows whose display text contains every word of `query`, case-insensitive, in their original order. */
export function searchRows<T extends { key: string }>(rows: readonly T[], query: string, display: (key: string) => string): T[] {
  const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [...rows];
  return rows.filter((r) => {
    const text = `${display(r.key)} ${r.key}`.toLowerCase();
    return words.every((w) => text.includes(w));
  });
}
