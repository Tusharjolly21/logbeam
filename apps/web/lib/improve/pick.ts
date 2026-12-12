import { buyerTips } from "./buyers";
import { funnelTips } from "./funnels";
import { problemTips } from "./problems";
import { speedTips } from "./speed";
import { SECTION_OF, SECTIONS, type ImproveInput, type Tip, type TipKind, type TipSection } from "./types";
import { deviceTips, landingTips } from "./visits";

/** Tips a section shows before "Show more", so the page stays a short list. */
export const MAX_PER_SECTION = 5;

/** Order of kinds on an equal impact: broken things first. */
const KIND_ORDER: Record<TipKind, number> = { broken_page: 0, form_left: 1, rage_click: 2, slow_page: 3, funnel_leak: 4, landing_bounce: 5, device_bounce: 6, buyer_source: 7 };

/** What a tip is about, for a stable order on ties. */
export function tipId(t: Tip): string {
  switch (t.kind) {
    case "broken_page":
    case "slow_page":
    case "landing_bounce":
      return `${t.kind}:${t.path}`;
    case "rage_click":
      return `${t.kind}:${t.path}\u0000${t.target}`;
    case "form_left":
      return `${t.kind}:${t.path}\u0000${t.form}`;
    case "device_bounce":
      return `${t.kind}:${t.worse}`;
    case "funnel_leak":
      return `${t.kind}:${t.funnelId}`;
    case "buyer_source":
      return `${t.kind}:${t.direction}:${t.source}`;
  }
}

/** Biggest impact first (how many visits, visitors or buyers the tip stands for), then kind, then subject. */
export function byImpact(a: Tip, b: Tip): number {
  const ia = tipId(a);
  const ib = tipId(b);
  return b.impact - a.impact || KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || (ia < ib ? -1 : ia > ib ? 1 : 0);
}

export interface SectionTips {
  section: TipSection;
  /** Every tip of the section, strongest first. The page shows MAX_PER_SECTION and folds the rest away. */
  tips: Tip[];
}

/** Every tip the rules find, before any cut. */
export function allTips(input: ImproveInput): Tip[] {
  return [
    ...problemTips(input.problems),
    ...speedTips(input.speed),
    ...landingTips(input.landing),
    ...deviceTips(input.devices),
    ...funnelTips(input.funnels),
    ...buyerTips(input.buyers),
  ];
}

/** The tips by section, each ranked. Sections with no tips are left out. */
export function sectionsOf(all: readonly Tip[]): SectionTips[] {
  return SECTIONS.map((section) => {
    const tips = all.filter((t) => SECTION_OF[t.kind] === section).sort(byImpact);
    return { section, tips };
  }).filter((s) => s.tips.length > 0);
}

/** allTips, then sectionsOf. */
export function pickTips(input: ImproveInput): SectionTips[] {
  return sectionsOf(allTips(input));
}
