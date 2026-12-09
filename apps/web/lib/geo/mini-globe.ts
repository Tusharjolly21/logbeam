import { GRID } from "./world.generated";
import { landDots, orthographic } from "./world";

/** One land dot of a small globe, on the near side, in pixels from the centre (y down). */
export interface MiniDot {
  x: number;
  y: number;
  /** 0 at the rim, 1 facing the viewer: for depth shading. */
  z: number;
  country: string;
}

/**
 * The near side of a dotted globe small enough for an icon: every `stride`-th dot of the map grid
 * along both axes (the full 2° grid would merge into a grey disc at icon size), facing lon/lat.
 */
export function miniGlobe(view: { lon: number; lat: number }, radius: number, stride = 3): MiniDot[] {
  const out: MiniDot[] = [];
  for (const d of landDots()) {
    const col = Math.round((d.lon + 180 - GRID.step / 2) / GRID.step);
    const row = Math.round((GRID.latMax - d.lat) / GRID.step);
    if (col % stride || row % stride) continue;
    const p = orthographic(d.lon, d.lat, view.lon, view.lat, radius);
    if (p.z <= 0) continue;
    out.push({ x: p.x, y: p.y, z: p.z, country: d.country });
  }
  return out;
}
