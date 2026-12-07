import type { Dimension } from "../stats/dimensions";
import type { AttributionBy, BuyerDimension } from "./types";

/**
 * The `row` search param that opens an attribution row's drill-down. The key is prefixed so the
 * empty key (direct or unknown) still makes a non-empty param, and no key can be mistaken for it.
 */
export const ROW_PARAM = "row";

export function encodeRow(key: string): string {
  return `_${key}`;
}

/** The row's key, or null when the param is missing or was not made by `encodeRow`. */
export function decodeRow(param: string | undefined): string | null {
  return param?.startsWith("_") ? param.slice(1) : null;
}

/** The dashboard dimension each buyer dimension is labelled and iconed like. */
export const BUYER_AS_DIMENSION: Record<BuyerDimension, Dimension> = {
  source: "source",
  landing: "entry_page",
  country: "country",
  device: "device",
  browser: "browser",
  os: "os",
};

export const BUYER_TITLE: Record<BuyerDimension, string> = {
  source: "Sources",
  landing: "Landing pages",
  country: "Countries",
  device: "Devices",
  browser: "Browsers",
  os: "Operating systems",
};

export const BUYER_KEY_LABEL: Record<BuyerDimension, string> = {
  source: "Source",
  landing: "Landing page",
  country: "Country",
  device: "Device",
  browser: "Browser",
  os: "OS",
};

/**
 * The breakdowns worth showing for a row: all but the one the row is attributed by, since that
 * one would be a single line repeating the row itself.
 */
export function drilldownDimensions(by: AttributionBy, all: readonly BuyerDimension[]): BuyerDimension[] {
  return all.filter((d) => d !== by);
}
