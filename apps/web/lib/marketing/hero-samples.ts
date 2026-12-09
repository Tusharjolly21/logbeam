/**
 * Sample visits for the "Live" card on the landing hero.
 * Labelled as sample data on the page; nothing here is a real customer's traffic.
 */

import type { HeroRow } from "./demo";

export interface SampleVisit {
  /** ISO 3166-1 alpha-2. */
  country: string;
  page: string;
  /** Where the visit came from; `brand` names a bundled logo, null draws a globe. */
  source: string;
  brand: HeroRow["brand"];
  ago: string;
}

export const SAMPLE_VISITS: readonly SampleVisit[] = [
  { country: "DE", page: "/pricing", source: "ChatGPT", brand: "chatgpt", ago: "now" },
  { country: "US", page: "/blog/cookieless-analytics", source: "Hacker News", brand: "hackernews", ago: "12s" },
  { country: "IN", page: "/docs/install", source: "Google", brand: "google", ago: "31s" },
  { country: "GB", page: "/", source: "X", brand: "x", ago: "48s" },
  { country: "BR", page: "/changelog", source: "GitHub", brand: "github", ago: "1m" },
];
