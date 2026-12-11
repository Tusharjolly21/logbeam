import type { IconName } from "../marketing/content";
import { AI_TERMS } from "./terms-ai";
import { OUTCOME_TERMS } from "./terms-outcomes";
import { QUALITY_TERMS } from "./terms-quality";
import { SOURCE_TERMS } from "./terms-sources";
import { TRAFFIC_TERMS } from "./terms-traffic";
import type { GlossaryCategory, GlossaryTerm } from "./types";

export type { GlossaryCategory, GlossaryTerm } from "./types";

/** The glossary's groups, in the order the hub lists them. */
export const GLOSSARY_CATEGORIES: readonly { id: GlossaryCategory; title: string; icon: IconName; blurb: string }[] = [
  { id: "traffic", title: "Traffic", icon: "chart", blurb: "What a visit is made of." },
  { id: "sources", title: "Sources and campaigns", icon: "link", blurb: "Where visitors come from." },
  { id: "outcomes", title: "Goals and revenue", icon: "target", blurb: "What visits lead to." },
  { id: "quality", title: "Site quality", icon: "pulse", blurb: "Speed, reading and what breaks." },
  { id: "privacy", title: "Privacy", icon: "shield", blurb: "Counting without following people." },
  { id: "ai", title: "AI and search", icon: "assistant", blurb: "Assistants, crawlers and AI answers." },
];

/** Every term, by group. */
export const GLOSSARY_TERMS: readonly GlossaryTerm[] = [...TRAFFIC_TERMS, ...SOURCE_TERMS, ...OUTCOME_TERMS, ...QUALITY_TERMS, ...AI_TERMS];

export const GLOSSARY_HUB = {
  path: "/glossary",
  title: "Web analytics glossary",
  description: "Plain definitions of web analytics terms, from bounce rate and UTM parameters to AI crawlers, with formulas and exactly how LogBeam counts each one.",
  lead: "What each number means, how it is worked out, and exactly how LogBeam counts it.",
} as const;

export const glossaryPath = (t: Pick<GlossaryTerm, "slug">) => `/glossary/${t.slug}`;

export function glossaryTerm(slug: string): GlossaryTerm | undefined {
  return GLOSSARY_TERMS.find((t) => t.slug === slug);
}

export const termsIn = (category: GlossaryCategory): readonly GlossaryTerm[] => GLOSSARY_TERMS.filter((t) => t.category === category);

/** A term's related terms, in the order it names them. */
export const relatedTerms = (t: GlossaryTerm): readonly GlossaryTerm[] => t.related.map(glossaryTerm).filter((r): r is GlossaryTerm => r !== undefined);
