import { dotsPath } from "../geo/dot-map";
import { landDots, orthographic } from "../geo/world";

/** One group of the share images' globe: dots of one size and colour, drawn as a single SVG path. */
export interface DotLayer {
  d: string;
  /** Dot diameter in pixels (stroke width with round caps). */
  size: number;
  /** 0-1, lower towards the globe's edge so it reads as round. */
  opacity: number;
  /** Whether these dots are highlighted countries. */
  lit: boolean;
}

export interface GlobeDotsOptions {
  /** Where the globe's centre is, in image pixels; it may sit below the image so only its top shows. */
  cx: number;
  cy: number;
  radius: number;
  /** The longitude and latitude facing the viewer. */
  lon: number;
  lat: number;
  /** ISO codes of countries drawn in the accent colour. */
  lit?: ReadonlySet<string>;
  /** Image bounds: dots outside are dropped so the SVG stays small. */
  width: number;
  height: number;
}

/** Bands from the globe's edge (z near 0) to its middle (z = 1). */
const BANDS = [
  { min: 0, size: 3, opacity: 0.35 },
  { min: 0.3, size: 4.5, opacity: 0.6 },
  { min: 0.6, size: 6, opacity: 0.9 },
] as const;

/**
 * The near side of the dotted world globe as a handful of paths, for a static share image: the same land
 * dots the app's canvas globe uses, projected once, sorted into size bands and lit or plain.
 */
export function globeDotLayers(o: GlobeDotsOptions): DotLayer[] {
  const groups = new Map<string, { x: number; y: number }[]>();
  for (const dot of landDots()) {
    const p = orthographic(dot.lon, dot.lat, o.lon, o.lat, o.radius);
    if (p.z <= 0) continue;
    const x = o.cx + p.x;
    const y = o.cy + p.y;
    if (x < -8 || y < -8 || x > o.width + 8 || y > o.height + 8) continue;
    let band = 0;
    for (let i = 0; i < BANDS.length; i++) if (p.z >= BANDS[i]!.min) band = i;
    const key = `${band}:${o.lit?.has(dot.country) ? 1 : 0}`;
    let list = groups.get(key);
    if (!list) groups.set(key, (list = []));
    list.push({ x, y });
  }
  return [...groups]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, points]) => {
      const [band, lit] = key.split(":");
      const b = BANDS[Number(band)]!;
      return { d: dotsPath(points), size: b.size, opacity: b.opacity, lit: lit === "1" };
    });
}
