export type SearchParams = Record<string, string | undefined>;

/**
 * Link to `path` with the current params plus `patch`. A null or undefined value in the
 * patch removes that param. Keys are sorted so the same state always has the same URL.
 */
export function hrefWith(path: string, current: SearchParams, patch: Record<string, string | null | undefined>): string {
  const merged: Record<string, string> = {};
  for (const [k, v] of Object.entries({ ...current, ...patch })) if (v != null && v !== "") merged[k] = v;
  const qs = new URLSearchParams(Object.entries(merged).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))).toString();
  return qs ? `${path}?${qs}` : path;
}

/** Next.js search params can be arrays; the dashboard only ever uses the first value. */
export function firstValues(sp: Record<string, string | string[] | undefined>): SearchParams {
  const out: SearchParams = {};
  for (const [k, v] of Object.entries(sp)) out[k] = Array.isArray(v) ? v[0] : v;
  return out;
}
