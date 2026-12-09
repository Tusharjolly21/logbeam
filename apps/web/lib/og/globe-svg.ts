import { placePins, type GlobePin, type GlobeView } from "../geo/globe";
import { countryCenter, landDots, orthographic, shadeLevels } from "../geo/world";

export interface GlobeColors {
  /** Plain land dots. */
  land: string;
  /** Dots of countries with visitors, and the pins. */
  accent: string;
  /** The thin outline of the sphere. */
  edge: string;
}

export interface GlobeSvgOptions {
  /** Radius of the sphere in pixels; the SVG is a square twice this plus a margin. */
  radius: number;
  pins: readonly GlobePin[];
  colors: GlobeColors;
  /** Where the globe faces; by default the heaviest pins. */
  view?: GlobeView;
  /** How many of the heaviest pins get a ring. */
  rings?: number;
}

const round = (n: number) => Math.round(n * 10) / 10;

/**
 * The dotted globe as a still SVG, for share images (next/og draws it from a data URL). The same land dots as the
 * app's turning globe: near side only, dimmer towards the edge, countries with visitors in the accent by how many,
 * and a ring on the busiest few.
 */
export function dottedGlobeSvg({ radius, pins, colors, view, rings = 3 }: GlobeSvgOptions): string {
  const placed = placePins(pins);
  const facing = view ?? viewForPins(pins);
  const levels = shadeLevels(placed.map((p) => ({ country: p.country, value: p.weight })));
  const m = Math.ceil(radius * 0.08);
  const size = radius * 2 + m * 2;
  const c = radius + m;
  // Dots shrink a little on big globes, so a 2° grid reads as texture, not as stripes.
  const dot = Math.max(0.8, Math.min(radius * 0.0105, 1 + radius * 0.004));
  const parts: string[] = [`<circle cx="${c}" cy="${c}" r="${radius}" fill="none" stroke="${colors.edge}" stroke-width="1"/>`];
  for (const d of landDots()) {
    const p = orthographic(d.lon, d.lat, facing.lon, facing.lat, radius);
    if (p.z <= 0.08) continue;
    const level = levels.get(d.country) ?? 0;
    const depth = 0.12 + 0.88 * p.z;
    const fill = level > 0 ? colors.accent : colors.land;
    const alpha = level > 0 ? depth * (0.35 + level * 0.16) : depth * 0.55;
    parts.push(`<circle cx="${round(c + p.x)}" cy="${round(c + p.y)}" r="${round(dot)}" fill="${fill}" fill-opacity="${round(alpha * 100) / 100}"/>`);
  }
  for (const [i, pin] of placed.entries()) {
    const p = orthographic(pin.lon, pin.lat, facing.lon, facing.lat, radius);
    if (p.z <= 0.1) continue;
    const x = round(c + p.x);
    const y = round(c + p.y);
    if (i < rings) {
      const r = round(dot * (4 + pin.weight * 5));
      parts.push(`<circle cx="${x}" cy="${y}" r="${r}" fill="${colors.accent}" fill-opacity="0.12" stroke="${colors.accent}" stroke-opacity="0.5" stroke-width="1"/>`);
    }
    parts.push(`<circle cx="${x}" cy="${y}" r="${round(dot * 2.2)}" fill="${colors.accent}"/>`);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${parts.join("")}</svg>`;
}

/**
 * A view that shows as many of the pins as it can: facing their weighted middle (longitudes averaged on the circle,
 * so pins either side of the date line do not cancel out), tipped a little north.
 */
export function viewForPins(pins: readonly GlobePin[], lat = 22): GlobeView {
  const placed = placePins(pins).slice(0, 6);
  if (placed.length === 0) return { lon: 10, lat };
  let x = 0;
  let y = 0;
  for (const p of placed) {
    x += Math.cos((p.lon * Math.PI) / 180) * p.weight;
    y += Math.sin((p.lon * Math.PI) / 180) * p.weight;
  }
  return { lon: Math.round((Math.atan2(y, x) * 180) / Math.PI), lat };
}

/** Where a country's pin lands on a globe drawn by dottedGlobeSvg, from the SVG's top left; null when it faces away. */
export function pinPosition(code: string, view: GlobeView, radius: number): { x: number; y: number } | null {
  const center = countryCenter(code);
  if (!center) return null;
  const p = orthographic(center[0], center[1], view.lon, view.lat, radius);
  if (p.z <= 0.1) return null;
  const c = radius + Math.ceil(radius * 0.08);
  return { x: c + p.x, y: c + p.y };
}

/** The globe as a data URL, ready for an <img> in next/og. */
export function dottedGlobeDataUrl(options: GlobeSvgOptions): string {
  return `data:image/svg+xml;base64,${Buffer.from(dottedGlobeSvg(options)).toString("base64")}`;
}
