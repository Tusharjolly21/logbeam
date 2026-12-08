import { countryCenter, flat, landDots, shadeLevels } from "./world";

/** Width of the flat map's coordinate space: one unit per degree, so every grid dot sits on whole numbers. */
export const MAP_WIDTH = 360;

/** One country with a value: its dots as one SVG path, and its shade. */
export interface CountryLayer {
  country: string;
  value: number;
  /** 1-4, see shadeLevels. */
  level: number;
  /** Dots as zero-length strokes; drawn with round caps they become circles. */
  d: string;
  /** True when the country is too small for a grid dot and is drawn as one larger dot at its centre. */
  small: boolean;
}

export interface DotMapLayers {
  /** Every land dot of a country without a value, as one path. */
  base: string;
  /** Countries with a value, the biggest value last so it is drawn on top. */
  countries: CountryLayer[];
}

type Point = { x: number; y: number };

const at = (lon: number, lat: number): Point => flat(lon, lat, MAP_WIDTH);

const round = (n: number) => Math.round(n * 10) / 10;

/**
 * Dots as one path of zero-length strokes. Each dot after the first moves relative to the last
 * ("m2 0h0"), which keeps a whole map's worth of dots to a few kilobytes.
 */
export function dotsPath(points: readonly Point[]): string {
  let d = "";
  let last: Point | null = null;
  for (const p of points) {
    d += last ? `m${round(p.x - last.x)} ${round(p.y - last.y)}h0` : `M${round(p.x)} ${round(p.y)}h0`;
    last = p;
  }
  return d;
}

/**
 * The dotted map's layers for a set of per-country values (visitors, usually). Countries the
 * map cannot place are left out; ones with no grid dot of their own get a single dot.
 */
export function dotMapLayers(values: ReadonlyArray<{ country: string; value: number }>): DotMapLayers {
  const levels = shadeLevels(values);
  const totals = new Map<string, number>();
  for (const { country, value } of values) {
    const code = country.toUpperCase();
    if (levels.has(code)) totals.set(code, (totals.get(code) ?? 0) + value);
  }
  const base: Point[] = [];
  const points = new Map<string, Point[]>();
  for (const d of landDots()) {
    if (!levels.has(d.country)) base.push(at(d.lon, d.lat));
    else if (points.has(d.country)) points.get(d.country)!.push(at(d.lon, d.lat));
    else points.set(d.country, [at(d.lon, d.lat)]);
  }
  const countries: CountryLayer[] = [];
  for (const [country, level] of levels) {
    let own = points.get(country);
    const small = own === undefined;
    if (small) {
      const center = countryCenter(country);
      if (!center) continue;
      own = [at(center[0], center[1])];
    }
    countries.push({ country, value: totals.get(country) ?? 0, level, d: dotsPath(own!), small });
  }
  countries.sort((a, b) => a.value - b.value || a.country.localeCompare(b.country));
  return { base: dotsPath(base), countries };
}

/** Position of a country's pin on the flat map, or null when the map cannot place it. */
export function pinPoint(country: string): { x: number; y: number } | null {
  const at = countryCenter(country);
  return at ? flat(at[0], at[1], MAP_WIDTH) : null;
}
