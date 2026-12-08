import type { DateRange } from "../range";
import type { FunnelStats } from "../stats/types";
import type { Funnel, FunnelStep } from "./types";

export interface FunnelReportStep extends FunnelStep {
  visitors: number;
  /** Share of the first step's visitors who reached this step, 0..1. Null when nobody started. */
  ofFirst: number | null;
  /** Visitors lost since the previous step (0 for the first step). */
  dropped: number;
}

export interface FunnelReport {
  funnel: Funnel;
  steps: FunnelReportStep[];
  /** Overall conversion: last step / first step. */
  conversion: number | null;
  /** Mean time from the first step to the last among visitors who finished, in ms. */
  avgCompletionMs: number | null;
}

export async function loadFunnelReport(stats: FunnelStats, funnel: Funnel, siteId: string, range: DateRange): Promise<FunnelReport> {
  const { reached, avgCompletionMs } = await stats.funnel(siteId, range, funnel.steps, funnel.windowDays);
  const first = reached[0] ?? 0;
  const steps = funnel.steps.map((s, i) => {
    const visitors = reached[i] ?? 0;
    return { ...s, visitors, ofFirst: first > 0 ? visitors / first : null, dropped: i === 0 ? 0 : (reached[i - 1] ?? 0) - visitors };
  });
  return { funnel, steps, conversion: first > 0 ? (reached.at(-1) ?? 0) / first : null, avgCompletionMs };
}
