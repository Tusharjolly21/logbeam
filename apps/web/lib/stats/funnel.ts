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

/** One visitor's (or one visitor-day's) way through a funnel. */
export interface FunnelProgress {
  /** Deepest step reached in order within the window, 0 when the first step never happened. */
  level: number;
  /** For a visitor who reached the last step: time from that chain's first step to the last, in ms. */
  completionMs: number | null;
}

/**
 * Deepest step reached in order within `windowMs` of the chain's first step, like ClickHouse
 * windowFunnel in its default mode, and how long the first full completion took. `timeline` is
 * sorted by time; `matches[i]` tells whether an event satisfies step i. A later first step starts a
 * fresh chain, so a visitor who comes back is measured from their latest start.
 *
 * ClickHouseStats.funnel runs the same automaton in SQL (arrayFold); keep the two in step.
 */
export function funnelProgress<T>(timeline: readonly T[], time: (item: T) => number, matches: readonly ((item: T) => boolean)[], windowMs: number): FunnelProgress {
  const last = matches.length - 1;
  // starts[i] = start time of the latest chain that has reached step i (0-based), if any.
  const starts: (number | undefined)[] = new Array(matches.length).fill(undefined);
  let completionMs: number | null = null;
  for (const item of timeline) {
    const t = time(item);
    // Walk steps backwards so one event advances a chain by at most one step.
    for (let i = last; i >= 0; i--) {
      if (!matches[i]!(item)) continue;
      if (i === 0) starts[0] = t;
      else {
        const start = starts[i - 1];
        if (start !== undefined && t - start <= windowMs) starts[i] = start;
      }
    }
    const done = starts[last];
    if (completionMs === null && done !== undefined) completionMs = t - done;
  }
  for (let i = last; i >= 0; i--) if (starts[i] !== undefined) return { level: i + 1, completionMs };
  return { level: 0, completionMs: null };
}

/** Mean of the completion times, rounded to the millisecond; null when nobody completed. */
export function averageCompletion(times: Iterable<number>): number | null {
  let sum = 0;
  let n = 0;
  for (const t of times) {
    sum += t;
    n++;
  }
  return n === 0 ? null : Math.round(sum / n);
}
