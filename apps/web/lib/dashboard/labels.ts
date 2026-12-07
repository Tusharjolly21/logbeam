import type { Dimension } from "../stats/dimensions";
import type { Filter, FilterDimension } from "../stats/filters";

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
    case "device":
      return value.charAt(0).toUpperCase() + value.slice(1);
    default:
      return value;
  }
}

const FILTER_NAMES: Record<FilterDimension, string> = {
  page: "Page",
  entry_page: "Entry page",
  exit_page: "Exit page",
  hostname: "Hostname",
  source: "Source",
  utm_source: "UTM source",
  utm_medium: "UTM medium",
  utm_campaign: "UTM campaign",
  device: "Device",
  browser: "Browser",
  os: "OS",
  country: "Country",
};

/** "Source is Direct / none", "Country is 🇮🇳 India": how an active filter reads in the filter bar. */
export function filterText(f: Filter): { name: string; value: string } {
  const empty = f.dimension === "source" ? "Direct / none" : f.dimension.startsWith("utm_") ? "(none)" : "(unknown)";
  return { name: FILTER_NAMES[f.dimension], value: dimensionLabel(f.dimension, f.value) ?? empty };
}
