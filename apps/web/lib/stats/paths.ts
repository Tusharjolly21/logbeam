/**
 * Journeys: the pages each session went through, in order. A session's path is its page views'
 * paths by time with repeats in a row collapsed (a reload of /pricing is one step), so "/ → /pricing
 * → /pricing → /signup" is the path "/ → /pricing → /signup". Sessions are the ones the Sessions list
 * shows (per visitor-day, split at 30 minute gaps); sessions without a page view have no path.
 *
 * These functions are the reference the ClickHouse queries (clickhouse.ts) are checked against.
 */

import type { DateRange } from "../range";

/** Where a path to explore starts: at the session's first page (entry) or at the first visit of its first page anywhere. */
export type PathAnchor = "entry" | "any";

/** Exit row key: the session ended after the prefix. Real paths always start with "/". */
export const PATH_EXIT = "";

/** Longest prefix the explorer follows, so a URL can't ask for an unbounded query. */
export const MAX_PATH_STEPS = 6;

export interface PathStep {
  /** The next page's path, or PATH_EXIT. */
  key: string;
  sessions: number;
}

export interface NextSteps {
  /** Sessions whose path matches the prefix (all sessions with a page view when the prefix is empty). */
  total: number;
  rows: PathStep[];
}

export interface TopPath {
  path: string[];
  sessions: number;
}

export interface PathStats {
  /**
   * What sessions did after `prefix`. With an empty prefix: the entry pages ("entry"), or every page
   * with the sessions that visited it ("any"). Otherwise the page after the prefix, with PATH_EXIT for
   * sessions that ended there. Ranked by sessions, then path.
   */
  nextSteps(siteId: string, range: DateRange, prefix: readonly string[], anchor: PathAnchor, limit: number): Promise<NextSteps>;
  /**
   * The most common paths from the entry page among sessions that viewed 2+ pages, cut to their first
   * `steps` pages. `total` counts those sessions. (Single page sessions are the entry pages breakdown.)
   */
  topPaths(siteId: string, range: DateRange, steps: number, limit: number): Promise<{ total: number; rows: TopPath[] }>;
}

/** A session's page paths in time order with repeats in a row collapsed. */
export function collapseRepeats(paths: readonly string[]): string[] {
  return paths.filter((p, i) => i === 0 || p !== paths[i - 1]);
}

const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** Element by element, a shorter path first when one is a prefix of the other (ClickHouse's array order). */
export function comparePaths(a: readonly string[], b: readonly string[]): number {
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    const c = compare(a[i]!, b[i]!);
    if (c !== 0) return c;
  }
  return a.length - b.length;
}

/** Index where `prefix` starts in `seq` under the anchor, or -1. "any" anchors at the first visit of prefix[0]. */
export function prefixAt(seq: readonly string[], prefix: readonly string[], anchor: PathAnchor): number {
  if (prefix.length === 0) return 0;
  const at = anchor === "entry" ? 0 : seq.indexOf(prefix[0]!);
  if (at < 0 || at + prefix.length > seq.length) return -1;
  return prefix.every((p, i) => seq[at + i] === p) ? at : -1;
}

function rank(counts: Map<string, number>, limit: number): PathStep[] {
  return [...counts]
    .map(([key, sessions]) => ({ key, sessions }))
    .sort((a, b) => b.sessions - a.sessions || compare(a.key, b.key))
    .slice(0, limit);
}

export function nextSteps(paths: readonly (readonly string[])[], prefix: readonly string[], anchor: PathAnchor, limit: number): NextSteps {
  const counts = new Map<string, number>();
  let total = 0;
  const add = (k: string) => counts.set(k, (counts.get(k) ?? 0) + 1);
  for (const seq of paths) {
    if (seq.length === 0) continue;
    if (prefix.length === 0) {
      total += 1;
      if (anchor === "entry") add(seq[0]!);
      else new Set(seq).forEach(add);
      continue;
    }
    const at = prefixAt(seq, prefix, anchor);
    if (at < 0) continue;
    total += 1;
    add(seq[at + prefix.length] ?? PATH_EXIT);
  }
  return { total, rows: rank(counts, limit) };
}

export function topPaths(paths: readonly (readonly string[])[], steps: number, limit: number): { total: number; rows: TopPath[] } {
  const counts = new Map<string, TopPath>();
  let total = 0;
  for (const seq of paths) {
    if (seq.length < 2) continue;
    total += 1;
    const path = seq.slice(0, steps);
    const key = path.join("\n");
    const row = counts.get(key) ?? { path, sessions: 0 };
    row.sessions += 1;
    counts.set(key, row);
  }
  const rows = [...counts.values()].sort((a, b) => b.sessions - a.sessions || comparePaths(a.path, b.path)).slice(0, limit);
  return { total, rows };
}
