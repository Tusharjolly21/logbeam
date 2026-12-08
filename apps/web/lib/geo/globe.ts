import { countryCenter, landDots, orthographic, type LandDot } from "./world";

/** Where the globe faces: the longitude and latitude at its centre, in degrees. */
export interface GlobeView {
  lon: number;
  lat: number;
}

/** A pin asked for by a caller: a country and how much is happening there. */
export interface GlobePin {
  /** ISO 3166-1 alpha-2, any case. */
  country: string;
  weight: number;
}

/** A pin that can be drawn: known country, its centre, and its weight scaled to 0-1 against the heaviest. */
export interface PlacedPin {
  country: string;
  lon: number;
  lat: number;
  weight: number;
}

/** How far the globe may tip north or south, so it never shows a pole head on. */
export const MAX_TILT = 60;

/**
 * Pins with a known position, duplicates merged, heaviest first, weights scaled so the heaviest is 1.
 * Unknown codes and pins with no weight are dropped.
 */
export function placePins(pins: readonly GlobePin[]): PlacedPin[] {
  const sums = new Map<string, number>();
  for (const { country, weight } of pins) {
    if (!(weight > 0)) continue;
    const code = country.toUpperCase();
    if (!countryCenter(code)) continue;
    sums.set(code, (sums.get(code) ?? 0) + weight);
  }
  const max = Math.max(0, ...sums.values());
  return [...sums]
    .map(([country, sum]) => {
      const [lon, lat] = countryCenter(country)!;
      return { country, lon, lat, weight: sum / max };
    })
    .sort((a, b) => b.weight - a.weight || a.country.localeCompare(b.country));
}

/** The view that faces the heaviest pin, tipped a little so the globe reads as round. */
export function startView(pins: readonly PlacedPin[], fallback: GlobeView = { lon: 10, lat: 25 }): GlobeView {
  const top = pins[0];
  if (!top) return fallback;
  return { lon: top.lon, lat: clamp(top.lat * 0.5, -15, 25) };
}

/** The view after turning by `dLon` and tipping by `dLat` degrees: longitude wraps, latitude stops at MAX_TILT. */
export function turn(view: GlobeView, dLon: number, dLat: number): GlobeView {
  return { lon: wrap(view.lon + dLon), lat: clamp(view.lat + dLat, -MAX_TILT, MAX_TILT) };
}

/** Land dots ready for drawing many times a second: trigonometry that never changes, worked out once. */
export interface PreparedDots {
  count: number;
  lon: Float64Array;
  lat: Float64Array;
  country: readonly string[];
}

const preparedCache = new WeakMap<readonly LandDot[], PreparedDots>();

/** Prepared once per list of dots (the map's own list by default). */
export function prepareDots(dots: readonly LandDot[] = landDots()): PreparedDots {
  const cached = preparedCache.get(dots);
  if (cached) return cached;
  const out: PreparedDots = {
    count: dots.length,
    lon: Float64Array.from(dots, (d) => d.lon),
    lat: Float64Array.from(dots, (d) => d.lat),
    country: dots.map((d) => d.country),
  };
  preparedCache.set(dots, out);
  return out;
}

/**
 * Projects every dot on the near side of a globe of `radius` facing `view` into `out`, as
 * [x, y, z, index] groups, and returns how many it wrote. `out` must hold 4 * dots.count numbers; it
 * is reused frame after frame so drawing allocates nothing.
 */
export function projectDots(out: Float64Array, dots: PreparedDots, view: GlobeView, radius: number): number {
  let n = 0;
  for (let i = 0; i < dots.count; i++) {
    const p = orthographic(dots.lon[i]!, dots.lat[i]!, view.lon, view.lat, radius);
    if (p.z <= 0) continue;
    out[n * 4] = p.x;
    out[n * 4 + 1] = p.y;
    out[n * 4 + 2] = p.z;
    out[n * 4 + 3] = i;
    n++;
  }
  return n;
}

function wrap(lon: number): number {
  return ((((lon + 180) % 360) + 360) % 360) - 180;
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}
