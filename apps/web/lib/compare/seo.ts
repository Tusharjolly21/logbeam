import type { Metadata } from "next";
import { comparePath, compareTitle, type Competitor } from "./competitors";

export const COMPARE_HUB = {
  path: "/compare",
  title: "Compare LogBeam",
  description: "How LogBeam compares with Google Analytics, Plausible and Fathom on cookies, script size, funnels, revenue attribution, AI assistants and price.",
  lead: "Side by side with the tools people usually weigh it against. Facts about other products come from their own pages, with links.",
} as const;

function pageMetadata(path: string, title: string, description: string): Metadata {
  const full = `${title} · LogBeam`;
  return {
    title: { absolute: full },
    description,
    alternates: { canonical: path },
    robots: { index: true, follow: true },
    openGraph: { type: "article", siteName: "LogBeam", title: full, description, url: path },
  };
}

export const compareHubMetadata = (): Metadata => pageMetadata(COMPARE_HUB.path, COMPARE_HUB.title, COMPARE_HUB.description);
export const compareMetadata = (c: Competitor): Metadata => pageMetadata(comparePath(c), `${compareTitle(c)}: an honest comparison`, c.description);
