import type { ReactNode } from "react";
import type { SearchRowView } from "@/lib/search-console/report";

/** A list row ready to draw: what it says, an optional mark before it, and the live page it opens. */
export interface DisplayRow extends SearchRowView {
  text: string;
  mark?: ReactNode;
  url?: string | null;
}

/** Turns Search Console rows into display rows on the server, so the client table gets no functions. */
export function displayRows(
  rows: readonly SearchRowView[],
  { label = (k) => k, mark, open }: { label?: (key: string) => string; mark?: (key: string) => ReactNode; open?: (key: string) => string | null } = {},
): DisplayRow[] {
  return rows.map((r) => ({ ...r, text: label(r.key), mark: mark?.(r.key), url: open?.(r.key) ?? null }));
}
