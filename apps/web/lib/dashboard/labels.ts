import { CHANNEL_LABELS, isChannel } from "../stats/channels";
import { parsePlace, placeName } from "../stats/places";
import type { Dimension } from "../stats/dimensions";
import { isContains, PROP, VISITOR, type Filter, type FilterDimension, type FilterOp } from "../stats/filters";
import type { VisitorKind } from "../stats/returning";

const regionNames = new Intl.DisplayNames(["en"], { type: "region" });

/** "DE" -> "🇩🇪". Regional indicator symbols, so no image assets are needed. */
export function countryFlag(code: string): string {
  if (!/^[A-Z]{2}$/.test(code)) return "";
  return String.fromCodePoint(...[...code].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));
}

/** "DE" -> "Germany". Falls back to the code for anything Intl does not know (e.g. "XX"). */
export function countryName(code: string): string {
  if (!/^[A-Z]{2}$/.test(code)) return code;
  try {
    return regionNames.of(code) ?? code;
  } catch {
    return code;
  }
}

/**
 * Display text for a stored dimension value. Returns null for "" so the caller can show
 * the panel's own empty label ("Direct / none", "(unknown)"...).
 */
export function dimensionLabel(dimension: Dimension, value: string): string | null {
  if (value === "") return null;
  switch (dimension) {
    case "country": {
      const flag = countryFlag(value);
      return flag ? `${flag} ${countryName(value)}` : value;
    }
    case "region":
    case "city": {
      // "IN|Maharashtra|Mumbai" -> "🇮🇳 Mumbai". The flag says which country's place it is.
      const place = parsePlace(value);
      if (!place) return value;
      const flag = countryFlag(place.country);
      return flag ? `${flag} ${placeName(value)}` : placeName(value);
    }
    case "channel":
      return isChannel(value) ? CHANNEL_LABELS[value] : value;
    case "device":
      return value.charAt(0).toUpperCase() + value.slice(1);
    default:
      return value;
  }
}

export const FILTER_NAMES: Record<FilterDimension, string> = {
  page: "Page",
  entry_page: "Entry page",
  exit_page: "Exit page",
  hostname: "Hostname",
  source: "Source",
  channel: "Channel",
  utm_source: "UTM source",
  utm_medium: "UTM medium",
  utm_campaign: "UTM campaign",
  device: "Device",
  browser: "Browser",
  os: "OS",
  country: "Country",
  region: "Region",
  city: "City",
};

/** How a visitor kind reads in a filter chip: "Visitor is returning". */
export const VISITOR_KIND_LABELS: Record<VisitorKind, string> = { new: "new", returning: "returning" };

/** How each operator reads between the dimension and the value. */
export const FILTER_OP_LABELS: Record<FilterOp, string> = { is: "is", is_not: "is not", contains: "contains", not_contains: "does not contain" };

/**
 * "Source is Direct / none", "Country is not 🇮🇳 India", "Page contains “blog”": how an active
 * filter reads in the filter bar. Text searched for is shown as typed, in quotes.
 */
export function filterText(f: Filter): { name: string; op: string; value: string } {
  const op = FILTER_OP_LABELS[f.op ?? "is"];
  if (f.dimension === PROP) return { name: f.property ?? "", op, value: isContains(f.op) ? `“${f.value}”` : f.value === "" ? "(not set)" : f.value };
  if (f.dimension === VISITOR) return { name: "Visitor", op, value: VISITOR_KIND_LABELS[f.value as keyof typeof VISITOR_KIND_LABELS] ?? f.value };
  if (isContains(f.op)) return { name: FILTER_NAMES[f.dimension], op, value: `“${f.value}”` };
  const empty = f.dimension === "source" ? "Direct / none" : f.dimension.startsWith("utm_") ? "(none)" : "(unknown)";
  return { name: FILTER_NAMES[f.dimension], op, value: dimensionLabel(f.dimension, f.value) ?? empty };
}

/** "Page contains “blog” · Country is not 🇮🇳 India": a set of filters in one line. */
export function filtersSummary(filters: readonly Filter[]): string {
  return filters
    .map((f) => {
      const { name, op, value } = filterText(f);
      return `${name} ${op} ${value}`;
    })
    .join(" · ");
}
