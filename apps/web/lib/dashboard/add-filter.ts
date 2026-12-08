import { countryName, dimensionLabel } from "./labels";
import type { Dimension } from "../stats/dimensions";
import { FILTER_OPS, isContains, isFilterDimension, isFilterOp, type Filter, type FilterDimension, type FilterOp } from "../stats/filters";

/** Longest text a filter takes; matches what parseFilters accepts. */
export const MAX_FILTER_TEXT = 512;

/**
 * Operators offered for a dimension. Countries are stored as two-letter codes, so searching
 * inside them would surprise ("contains ind" would not find India): they get is and is not only.
 */
export function opsFor(dimension: FilterDimension): readonly FilterOp[] {
  return dimension === "country" ? ["is", "is_not"] : FILTER_OPS;
}

let countryCodes: Map<string, string> | null = null;

/** Old or special codes Intl still names ("DD" is also "Germany"); a name should find today's code. */
const NOT_COUNTRIES = new Set(["AN", "BU", "CS", "DD", "DY", "EU", "EZ", "FX", "HV", "NH", "NT", "QO", "RH", "SU", "TP", "UN", "VD", "XA", "XB", "YD", "YU", "ZR", "ZZ"]);

/** "india", "IN" or "uk" -> the code countries are stored under ("IN", "GB"); null when none matches. */
export function countryCode(text: string): string | null {
  if (!countryCodes) {
    countryCodes = new Map();
    for (let a = 65; a <= 90; a++)
      for (let b = 65; b <= 90; b++) {
        const code = String.fromCharCode(a, b);
        const name = countryName(code);
        if (name !== code && !NOT_COUNTRIES.has(code) && !countryCodes.has(name.toLowerCase())) countryCodes.set(name.toLowerCase(), code);
      }
  }
  const t = text.trim();
  // A two-letter code is read as the country it names, so an old alias ("UK") finds today's code ("GB").
  const name = /^[A-Za-z]{2}$/.test(t) ? countryName(t.toUpperCase()) : t;
  return countryCodes.get(name.toLowerCase()) ?? null;
}

/** What the Add filter form sends, before it is checked. */
export interface FilterDraft {
  dimension: string;
  op: string;
  value: string;
}

/**
 * The filter a filled-in form stands for, or the reason it cannot be applied. Text is trimmed;
 * a country can be given by name or code.
 */
export function draftToFilter(draft: FilterDraft): { ok: true; filter: Filter } | { ok: false; error: string } {
  if (!isFilterDimension(draft.dimension)) return { ok: false, error: "Pick what to filter by." };
  const dimension = draft.dimension;
  if (!isFilterOp(draft.op) || !opsFor(dimension).includes(draft.op)) return { ok: false, error: "Pick how to compare." };
  const op = draft.op;
  const text = draft.value.trim();
  if (text === "") return { ok: false, error: isContains(op) ? "Type the text to look for." : "Type or pick a value." };
  if (text.length > MAX_FILTER_TEXT) return { ok: false, error: `Use at most ${MAX_FILTER_TEXT} characters.` };
  if (dimension === "country") {
    const code = countryCode(text);
    if (!code) return { ok: false, error: `No country called “${text}”.` };
    return { ok: true, filter: { dimension, op, value: code } };
  }
  return { ok: true, filter: { dimension, op, value: text } };
}

/** The operator a filter chip switches to: is <-> is not, contains <-> does not contain. */
export function negatedOp(op: FilterOp = "is"): FilterOp {
  return ({ is: "is_not", is_not: "is", contains: "not_contains", not_contains: "contains" } as const)[op];
}

/** Values the Add filter form offers per dimension: the non-empty rows already on screen, with their display text. */
export function filterSuggestions(breakdowns: Partial<Record<Dimension, readonly { key: string }[]>>): Partial<Record<FilterDimension, { value: string; label: string }[]>> {
  const out: Partial<Record<FilterDimension, { value: string; label: string }[]>> = {};
  for (const [dimension, rows] of Object.entries(breakdowns) as [Dimension, readonly { key: string }[]][]) {
    if (!isFilterDimension(dimension) || !rows) continue;
    const values = rows.filter((r) => r.key !== "").map((r) => ({ value: r.key, label: dimensionLabel(dimension, r.key) ?? r.key }));
    if (values.length > 0) out[dimension] = values;
  }
  return out;
}
