/**
 * Funnel helpers shared by both adapters.
 */

/** [deepest level reached, visitors] pairs -> visitors who reached each step (level >= step). */
export function reachedPerStep(steps: number, levels: Iterable<[number, number]>): number[] {
  const atLevel = new Array<number>(steps + 1).fill(0);
  for (const [level, visitors] of levels) if (level >= 1 && level <= steps) atLevel[level]! += visitors;
  const out = new Array<number>(steps).fill(0);
  let running = 0;
  for (let level = steps; level >= 1; level--) {
    running += atLevel[level]!;
    out[level - 1] = running;
  }
  return out;
}

/**
 * Deepest step reached in order within `windowMs` of the chain's first step, like ClickHouse
 * windowFunnel in its default mode. `timeline` is one visitor-day's events sorted by time;
 * `matches[i]` tells whether an event satisfies step i.
 */
export function funnelLevel<T>(timeline: readonly T[], time: (item: T) => number, matches: readonly ((item: T) => boolean)[], windowMs: number): number {
  // starts[i] = start time of the latest chain that has reached step i (0-based), if any.
  const starts: (number | undefined)[] = new Array(matches.length).fill(undefined);
  for (const item of timeline) {
    const t = time(item);
    // Walk steps backwards so one event advances a chain by at most one step.
    for (let i = matches.length - 1; i >= 0; i--) {
      if (!matches[i]!(item)) continue;
      if (i === 0) starts[0] = t;
      else {
        const start = starts[i - 1];
        if (start !== undefined && t - start <= windowMs) starts[i] = start;
      }
    }
  }
  for (let i = matches.length - 1; i >= 0; i--) if (starts[i] !== undefined) return i + 1;
  return 0;
}
