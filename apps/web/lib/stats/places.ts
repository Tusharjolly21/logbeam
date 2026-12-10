/**
 * Regions and cities in the reports. Their names alone are not unique ("Punjab" is in India and in
 * Pakistan, there is a Springfield in many US states), so a row's key holds the place with what
 * contains it, joined by "|":
 * - region: "IN|Maharashtra" (country code, region name)
 * - city: "IN|Maharashtra|Mumbai" (country code, region name, city name; the region may be "")
 * A visit with no known region or city has the key "". The collector takes "|" out of the names.
 */

export interface Place {
  /** ISO 3166-1 alpha-2 country code. */
  country: string;
  region: string;
  /** "" in a region key. */
  city: string;
}

const SEP = "|";

/** The region key of a visit's place, or "" when its region is unknown. */
export function regionKey(country: string, region: string): string {
  return country && region ? `${country}${SEP}${region}` : "";
}

/** The city key of a visit's place, or "" when its city is unknown. */
export function cityKey(country: string, region: string, city: string): string {
  return country && city ? `${country}${SEP}${region}${SEP}${city}` : "";
}

/** A region or city key read back, or null for "" and anything that is not one. */
export function parsePlace(key: string): Place | null {
  const parts = key.split(SEP);
  if (parts.length === 2 && parts[0] && parts[1]) return { country: parts[0], region: parts[1], city: "" };
  if (parts.length === 3 && parts[0] && parts[2]) return { country: parts[0], region: parts[1]!, city: parts[2] };
  return null;
}

/** The place's own name: the city of a city key, the region of a region key. */
export function placeName(key: string): string {
  const p = parsePlace(key);
  return p ? p.city || p.region : key;
}

/** ClickHouse expressions with the same keys as regionKey and cityKey, over the events table's columns. */
export const REGION_SQL = "if(country = '' OR region = '', '', concat(country, '|', region))";
export const CITY_SQL = "if(country = '' OR city = '', '', concat(country, '|', region, '|', city))";
