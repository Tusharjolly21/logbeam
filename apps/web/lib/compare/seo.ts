import type { Metadata } from "next";
import { comparePath, compareTitle, type Competitor } from "./competitors";

/** How many products, from the start of COMPETITORS, the hub's description names (all of them would not fit a search result). */
export const HUB_NAMED = 7;

export const COMPARE_HUB = {
  path: "/compare",
  title: "Compare LogBeam",
  description: "LogBeam next to Google Analytics, PostHog, Plausible, Fathom, Umami, Matomo and Simple Analytics on cookies, script size, revenue, AI and price.",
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
/** "<Product> alternative" leads: it is what people type when they are ready to switch. */
export const alternativeTitle = (c: Pick<Competitor, "name">) => `${c.name} alternative`;
export const compareMetadata = (c: Competitor): Metadata => pageMetadata(comparePath(c), `${alternativeTitle(c)}: ${compareTitle(c)}`, c.description);
