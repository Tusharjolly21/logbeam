import { areaPath, smoothPath, type XY } from "../chart";

export interface SparklinePaths {
  /** The curve, or "" when there is nothing to draw. */
  line: string;
  /** The curve closed down to the bottom edge, for a soft fill. */
  area: string;
}

/**
 * SVG paths for a small trend line `width` by `height`. The lowest point sits on the bottom edge
 * only when it is zero: the scale starts at 0, so a flat busy site does not look like a crash.
 * `pad` keeps the stroke inside the box. All zeros draw a flat line along the bottom.
 */
export function sparklinePaths(values: readonly number[], width: number, height: number, pad = 2): SparklinePaths {
  if (values.length === 0) return { line: "", area: "" };
  const max = Math.max(0, ...values);
  const usable = height - pad * 2;
  const step = values.length > 1 ? (width - pad * 2) / (values.length - 1) : 0;
  const points: XY[] = values.map((v, i) => ({
    x: values.length > 1 ? pad + i * step : width / 2,
    y: pad + usable - (max > 0 ? (Math.max(0, v) / max) * usable : 0),
  }));
  const line = smoothPath(points);
  return { line, area: areaPath(line, points, height) };
}
