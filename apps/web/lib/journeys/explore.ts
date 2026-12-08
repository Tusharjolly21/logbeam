import type { DateRange } from "../range";
import { MAX_PATH_STEPS, PATH_EXIT, type PathAnchor, type PathStats, type TopPath } from "../stats/paths";

/** Pages a column of the explorer lists; the exit row is shown apart from them. */
export const COLUMN_ROWS = 10;
/** Fetched per column so the exit row is almost always among them even when it is small. */
const COLUMN_FETCH = 50;
export const TOP_PATHS = 12;
export const PATH_LENGTHS = [2, 3, 4, 5] as const;
export const DEFAULT_PATH_LENGTH = 4;
const MAX_PATH_CHARS = 500;

export interface ExplorerRow {
  key: string;
  sessions: number;
  /** Is this the page the next column follows? */
  selected: boolean;
}

export interface ExplorerColumn {
  /** The pages before this column's (empty for the first column). */
  prefix: string[];
  /** Sessions the column's shares are out of. */
  total: number;
  rows: ExplorerRow[];
  /** Sessions that ended after the prefix; null for the first column, or when too small to be fetched. */
  exits: number | null;
  /** Sessions that went to a page not listed. */
  others: number;
}

export interface JourneysReport {
  anchor: PathAnchor;
  columns: ExplorerColumn[];
  top: { total: number; rows: TopPath[]; length: number };
}

/**
 * The explored path from the URL: a JSON array of page paths, each starting with "/". Anything else,
 * or a path longer than the explorer follows, reads as no path.
 */
export function parseExplorePath(raw: string | undefined): string[] {
  if (!raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value) || value.length > MAX_PATH_STEPS) return [];
    return value.every((p) => typeof p === "string" && p.startsWith("/") && p.length <= MAX_PATH_CHARS) ? (value as string[]) : [];
  } catch {
    return [];
  }
}

export const formatExplorePath = (path: readonly string[]): string | null => (path.length ? JSON.stringify(path) : null);

export const parseAnchor = (raw: string | undefined): PathAnchor => (raw === "any" ? "any" : "entry");

export function parsePathLength(raw: string | undefined): number {
  const n = Number(raw);
  return (PATH_LENGTHS as readonly number[]).includes(n) ? n : DEFAULT_PATH_LENGTH;
}

/**
 * The explorer's columns: the first lists entry pages (or every page), and each page picked in `path`
 * opens a column of what sessions did next. Stops early when the path has no sessions in the range.
 */
export async function loadJourneys(
  stats: PathStats,
  siteId: string,
  range: DateRange,
  { path, anchor, length }: { path: readonly string[]; anchor: PathAnchor; length: number },
): Promise<JourneysReport> {
  const prefixes = Array.from({ length: Math.min(path.length, MAX_PATH_STEPS) + 1 }, (_, i) => path.slice(0, i));
  const [steps, top] = await Promise.all([
    Promise.all(prefixes.map((prefix) => stats.nextSteps(siteId, range, prefix, anchor, COLUMN_FETCH))),
    stats.topPaths(siteId, range, length, TOP_PATHS),
  ]);
  const columns: ExplorerColumn[] = [];
  for (const [i, step] of steps.entries()) {
    if (step.total === 0) break;
    const selectedKey = path[i];
    const pages = step.rows.filter((r) => r.key !== PATH_EXIT);
    const rows: ExplorerRow[] = pages.slice(0, COLUMN_ROWS).map((r) => ({ ...r, selected: r.key === selectedKey }));
    // Keep the picked page in view even when it is not among the top rows; the next column's total is its count.
    if (selectedKey !== undefined && !rows.some((r) => r.selected) && (steps[i + 1]?.total ?? 0) > 0) {
      rows.push({ key: selectedKey, sessions: steps[i + 1]!.total, selected: true });
    }
    // Every next step was fetched when fewer rows came back than asked for, so a missing exit row means none.
    const exits = i === 0 ? null : (step.rows.find((r) => r.key === PATH_EXIT)?.sessions ?? (step.rows.length < COLUMN_FETCH ? 0 : null));
    // In "any" mode the first column counts a session once per page, so it has no "other" remainder.
    const listed = rows.reduce((s, r) => s + r.sessions, 0) + (exits ?? 0);
    const others = i === 0 && anchor === "any" ? 0 : Math.max(0, step.total - listed);
    columns.push({ prefix: path.slice(0, i), total: step.total, rows, exits, others });
    if (selectedKey === undefined) break;
  }
  return { anchor, columns, top: { ...top, length } };
}
