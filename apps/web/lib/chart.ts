export interface XY {
  x: number;
  y: number;
}

/**
 * SVG path through the points as a smooth curve that never overshoots them (monotone cubic,
 * Fritsch-Carlson). A plain spline would dip below zero or above the peak between points,
 * which reads as data that is not there.
 */
export function smoothPath(points: XY[]): string {
  const n = points.length;
  if (n === 0) return "";
  const f = (v: number) => v.toFixed(1);
  if (n === 1) return `M${f(points[0]!.x)},${f(points[0]!.y)}`;
  if (n === 2) return `M${f(points[0]!.x)},${f(points[0]!.y)}L${f(points[1]!.x)},${f(points[1]!.y)}`;

  const dx: number[] = [];
  const slope: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const d = points[i + 1]!.x - points[i]!.x;
    dx.push(d);
    slope.push(d === 0 ? 0 : (points[i + 1]!.y - points[i]!.y) / d);
  }
  const tangent: number[] = [slope[0]!];
  for (let i = 1; i < n - 1; i++) {
    const a = slope[i - 1]!;
    const b = slope[i]!;
    tangent.push(a * b <= 0 ? 0 : (a + b) / 2);
  }
  tangent.push(slope[n - 2]!);
  // Limit tangents so each segment stays monotone.
  for (let i = 0; i < n - 1; i++) {
    const s = slope[i]!;
    if (s === 0) {
      tangent[i] = 0;
      tangent[i + 1] = 0;
      continue;
    }
    const a = tangent[i]! / s;
    const b = tangent[i + 1]! / s;
    const h = Math.hypot(a, b);
    if (h > 3) {
      tangent[i] = (3 * a * s) / h;
      tangent[i + 1] = (3 * b * s) / h;
    }
  }

  let d = `M${f(points[0]!.x)},${f(points[0]!.y)}`;
  for (let i = 0; i < n - 1; i++) {
    const p = points[i]!;
    const q = points[i + 1]!;
    const w = dx[i]! / 3;
    d += `C${f(p.x + w)},${f(p.y + tangent[i]! * w)},${f(q.x - w)},${f(q.y - tangent[i + 1]! * w)},${f(q.x)},${f(q.y)}`;
  }
  return d;
}

/** Closes a line path down to `baseline` so it can be filled as an area. */
export function areaPath(line: string, points: XY[], baseline: number): string {
  if (points.length === 0) return "";
  const first = points[0]!;
  const last = points[points.length - 1]!;
  return `${line}L${last.x.toFixed(1)},${baseline.toFixed(1)}L${first.x.toFixed(1)},${baseline.toFixed(1)}Z`;
}
