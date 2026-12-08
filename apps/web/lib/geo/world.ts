import { CENTER, GRID, LAND, OWNER } from "./world.generated";

/** One dot of the dotted world map: a point of land and the country it belongs to. */
export interface LandDot {
  lon: number;
  lat: number;
  /** ISO 3166-1 alpha-2, upper case. */
  country: string;
}

let dots: readonly LandDot[] | null = null;

/** Every land dot, decoded once from the generated grid. */
export function landDots(): readonly LandDot[] {
  if (dots) return dots;
  const out: LandDot[] = [];
  for (let i = 0; i * 3 < LAND.length; i++) {
    const cell = parseInt(LAND.slice(i * 3, i * 3 + 3), 36);
    const row = Math.floor(cell / GRID.cols);
    const col = cell % GRID.cols;
    out.push({
      lon: -180 + GRID.step / 2 + col * GRID.step,
      lat: GRID.latMax - row * GRID.step,
      country: OWNER.slice(i * 2, i * 2 + 2),
    });
  }
  dots = out;
  return out;
}

/** [longitude, latitude] of a country's centre, or null for an unknown code. */
export function countryCenter(code: string): readonly [number, number] | null {
  return CENTER[code.toUpperCase()] ?? null;
}

/** The map's latitude span, for the flat projection's aspect ratio. */
export const MAP_LAT = { max: GRID.latMax, min: GRID.latMax - (GRID.rows - 1) * GRID.step } as const;

/**
 * Flat (equirectangular) position of a point on a map `width` wide, with the height that keeps
 * degrees square. Returns pixels from the top left.
 */
export function flat(lon: number, lat: number, width: number): { x: number; y: number } {
  const k = width / 360;
  return { x: (lon + 180) * k, y: (MAP_LAT.max - lat) * k };
}

/** Height of the flat map for a given width. */
export function flatHeight(width: number): number {
  return ((MAP_LAT.max - MAP_LAT.min + GRID.step) * width) / 360;
}

const RAD = Math.PI / 180;

/**
 * A point on a globe of `radius` turned so that (`lon0`, `lat0`) faces the viewer. `x` and `y` are
 * from the globe's centre (y down); `z` above 0 is the near side, and its size says how squarely the
 * point faces the viewer, which shading uses.
 */
export function orthographic(lon: number, lat: number, lon0: number, lat0: number, radius: number): { x: number; y: number; z: number } {
  const l = (lon - lon0) * RAD;
  const p = lat * RAD;
  const p0 = lat0 * RAD;
  const cosP = Math.cos(p);
  return {
    x: radius * cosP * Math.sin(l),
    y: -radius * (Math.cos(p0) * Math.sin(p) - Math.sin(p0) * cosP * Math.cos(l)),
    z: Math.sin(p0) * Math.sin(p) + Math.cos(p0) * cosP * Math.cos(l),
  };
}

/**
 * Shade level 0-4 for each country from its value: 0 for none, then four steps on a square-root
 * scale, so one huge country does not wash every other one out to the lowest step.
 */
export function shadeLevels(values: ReadonlyArray<{ country: string; value: number }>): Map<string, number> {
  const max = Math.max(0, ...values.map((v) => v.value));
  const out = new Map<string, number>();
  if (max === 0) return out;
  for (const { country, value } of values) {
    if (value <= 0) continue;
    out.set(country.toUpperCase(), Math.max(1, Math.ceil(Math.sqrt(value / max) * 4)));
  }
  return out;
}
