import type { ImproveInput, Tip } from "./types";

/**
 * The step of each saved funnel where the most people stop. These are the funnel's own counts (the Funnels page shows
 * the same), so no test: only enough people at the step, and most of them stopping.
 */

/** The step before the drop needs this many visitors. */
export const MIN_FUNNEL_REACHED = 20;
/** At least this share of them must not reach the next step. */
export const MIN_FUNNEL_DROP = 0.5;

export function funnelTips(funnels: ImproveInput["funnels"]): Tip[] {
  if (!funnels) return [];
  const out: Tip[] = [];
  for (const { funnel, reached } of funnels) {
    let best: { step: number; share: number } | null = null;
    for (let i = 1; i < funnel.steps.length; i++) {
      const before = reached[i - 1] ?? 0;
      const after = reached[i] ?? 0;
      if (before < MIN_FUNNEL_REACHED) continue;
      const share = (before - after) / before;
      // Strictly larger: on a tie the earlier step, where the leak starts.
      if (!best || share > best.share) best = { step: i, share };
    }
    if (!best || best.share < MIN_FUNNEL_DROP) continue;
    const i = best.step;
    const before = reached[i - 1]!;
    const after = reached[i] ?? 0;
    out.push({
      kind: "funnel_leak",
      funnelId: funnel.id,
      funnel: funnel.name,
      from: funnel.steps[i - 1]!.name,
      to: funnel.steps[i]!.name,
      step: i,
      reached: before,
      went: after,
      impact: before - after,
    });
  }
  return out;
}
