import type { WaitlistRecord } from "./types";

const DAY = 86_400_000;

export interface WaitlistView {
  email: string;
  source: string;
  joinedAt: string;
  signedUpAt: string | null;
}

export const toWaitlistView = (r: WaitlistRecord): WaitlistView => ({
  email: r.email,
  source: r.source || "/",
  joinedAt: r.createdAt.toISOString(),
  signedUpAt: r.signedUpAt?.toISOString() ?? null,
});

export const WAITLIST_FILTERS = [
  { key: "all", label: "All" },
  { key: "waiting", label: "No account yet" },
  { key: "joined", label: "Made an account" },
] as const;
export type WaitlistFilter = (typeof WAITLIST_FILTERS)[number]["key"];

export function parseWaitlistFilter(value: string | undefined): WaitlistFilter {
  return WAITLIST_FILTERS.some((f) => f.key === value)
    ? (value as WaitlistFilter)
    : "all";
}

export function filterWaitlist(
  rows: readonly WaitlistView[],
  query: string,
  filter: WaitlistFilter,
): WaitlistView[] {
  const q = query.trim().toLowerCase();
  return rows.filter((r) => {
    if (filter === "waiting" && r.signedUpAt) return false;
    if (filter === "joined" && !r.signedUpAt) return false;
    return !q || r.email.includes(q) || r.source.toLowerCase().includes(q);
  });
}

export interface WaitlistTotals {
  entries: number;
  thisWeek: number;
  /** Made an account with the same address since. */
  converted: number;
  /** The page most people joined from, and how many. */
  topSource: { source: string; count: number } | null;
}

export function waitlistTotals(
  rows: readonly WaitlistView[],
  now: Date,
): WaitlistTotals {
  const bySource = new Map<string, number>();
  for (const r of rows)
    bySource.set(r.source, (bySource.get(r.source) ?? 0) + 1);
  const top = [...bySource].sort(
    (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
  )[0];
  return {
    entries: rows.length,
    thisWeek: rows.filter(
      (r) => Date.parse(r.joinedAt) > now.getTime() - 7 * DAY,
    ).length,
    converted: rows.filter((r) => r.signedUpAt).length,
    topSource: top ? { source: top[0], count: top[1] } : null,
  };
}

export const WAITLIST_CSV_HEADER = [
  "email",
  "joined from",
  "joined (UTC)",
  "made an account (UTC)",
] as const;

export function waitlistCsvRows(
  rows: readonly WaitlistView[],
): (string | null)[][] {
  const t = (iso: string | null) =>
    iso ? iso.slice(0, 16).replace("T", " ") : null;
  return rows.map((r) => [r.email, r.source, t(r.joinedAt), t(r.signedUpAt)]);
}
