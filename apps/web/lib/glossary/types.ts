import type { DocBlock, DocSection } from "../docs/guides";
import type { IconName } from "../marketing/content";

/**
 * The web analytics glossary at /glossary: one page per term, each saying what the term means in general and
 * exactly how LogBeam counts it. The "how LogBeam counts it" parts are read from the code that does the counting
 * (lib/stats, packages/shared, packages/script); change them together.
 */

export type GlossaryCategory = "traffic" | "sources" | "outcomes" | "quality" | "privacy" | "ai";

export interface GlossaryTerm {
  /** /glossary/<slug>. */
  slug: string;
  /** "Bounce rate". */
  term: string;
  category: GlossaryCategory;
  icon: IconName;
  /** The page's heading and title tag: "What is bounce rate?". */
  question: string;
  /** The meta description, 70 to 160 characters. */
  description: string;
  /** The answer in one or two sentences: shown first, and the part a search result quotes. */
  definition: string;
  /** How the number is worked out, where it is one. */
  formula?: string;
  sections: readonly DocSection[];
  /** Other terms worth reading next, by slug. */
  related: readonly string[];
}

export const p = (text: string): DocBlock => ({ kind: "p", text });
export const list = (...items: string[]): DocBlock => ({ kind: "list", items });
