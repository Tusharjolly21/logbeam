import type { PlanCatalog } from "@logbeam/billing";
import type { MarkId } from "@/lib/icons/brands";
import { formatPrice } from "../marketing/pricing";

/**
 * The "LogBeam vs X" pages, as data. Every claim about another product comes from that product's own pages,
 * listed in `sources` and checked on `checked`; where its pages say nothing, the cell says so rather than
 * guessing. LogBeam's own column is built from the billing catalog and the shipped feature set, so it never
 * says more than the product does.
 */

/** The rows every comparison table has, in order. */
export const ROW_KEYS = ["price", "trial", "cookies", "script", "funnels", "revenue", "ai", "crawlers", "hosting"] as const;
export type RowKey = (typeof ROW_KEYS)[number];

export const ROW_LABELS: Record<RowKey, string> = {
  price: "Starting price",
  trial: "Free trial",
  cookies: "Cookies",
  script: "Script size",
  funnels: "Funnels",
  revenue: "Revenue attribution",
  ai: "AI assistants (MCP)",
  crawlers: "AI crawler visits",
  hosting: "Where data is stored",
};

export interface Source {
  label: string;
  url: string;
}

export interface Competitor {
  /** /compare/<slug>. */
  slug: string;
  name: string;
  mark: MarkId;
  /** ISO date the sources were read. */
  checked: string;
  sources: readonly Source[];
  /** Meta description: who the page is for, in a search result's length. */
  description: string;
  /** One or two sentences under the title. */
  lead: string;
  /** What the other product's own pages say, row by row. */
  them: Record<RowKey, string>;
  /** Honest reasons to pick the other product. */
  theirStrengths: readonly string[];
  /** Why someone switching from it might pick LogBeam. */
  ourStrengths: readonly string[];
  /** How to move over: imports, or running both side by side. */
  switching: string;
}

/** LogBeam's column, from the catalog and what ships today. */
export function logbeamColumn(catalog: PlanCatalog): Record<RowKey, string> {
  const first = catalog.plans[0]!;
  return {
    price: `${formatPrice(first.priceCents.month)} a month for ${first.name} events and ${first.sites} sites`,
    trial: `${catalog.trial.days} days, no card`,
    cookies: "None in the default Private mode, so no banner for analytics",
    script: "Under 2 KB",
    funnels: "On every plan",
    revenue: "On every plan: Stripe, Dodo Payments and Polar webhooks tie each sale and refund to its visit",
    ai: "Built in: Claude, Cursor or any MCP client can read your stats, and tokens may add goals, funnels and notes",
    crawlers: "Reported from your own server: GPTBot, ClaudeBot, PerplexityBot and more",
    hosting: "Frankfurt, Germany (ClickHouse Cloud and Neon on AWS)",
  };
}

const CHECKED = "2026-12-09";

export const COMPETITORS: readonly Competitor[] = [
  {
    slug: "google-analytics",
    name: "Google Analytics",
    mark: "google",
    checked: CHECKED,
    sources: [
      { label: "GA4 cookie usage on websites", url: "https://support.google.com/analytics/answer/11397207" },
      { label: "Google Analytics MCP reference", url: "https://developers.google.com/analytics/devguides/reporting/data/v1/mcp" },
      { label: "Known bot-traffic exclusion", url: "https://support.google.com/analytics/answer/9888366" },
    ],
    description: "Looking for a Google Analytics alternative without cookies? Compare LogBeam and GA4 on cookies, script size, revenue, AI assistants and price.",
    lead: "Google Analytics 4 is free and does a great deal. LogBeam is a paid, much smaller tool that needs no cookie banner and ties visits to revenue out of the box.",
    them: {
      price: "Free (Google Analytics 360 is a paid enterprise edition)",
      trial: "Not needed: the standard edition is free",
      cookies: "Sets first-party cookies such as _ga and _ga_<container-id>",
      script: "Not published by Google",
      funnels: "Funnel explorations",
      revenue: "Ecommerce events you send from your site or tag manager",
      ai: "Google publishes an MCP server for the Analytics Data API",
      crawlers: "Not reported: known bot traffic is excluded",
      hosting: "Google's infrastructure",
    },
    theirStrengths: [
      "It costs nothing for most sites.",
      "It connects to Google Ads, Search Console and BigQuery.",
      "Explorations, audiences and attribution models go deeper than any simple dashboard.",
    ],
    ourStrengths: [
      "No cookies in the default mode, so analytics adds nothing to your cookie banner.",
      "A script under 2 KB that loads after your page.",
      "One calm dashboard instead of reports you have to build.",
      "Revenue from Stripe, Dodo Payments and Polar tied to the visit that earned it, with no tag manager.",
      "AI crawler visits, which a tag in the browser doesn't see because most crawlers don't run JavaScript.",
    ],
    switching:
      "Add the LogBeam tag next to Google Analytics and run both for a few weeks before you remove the old one. Expect the numbers to differ: the two count visitors and sessions differently. Importing Google Analytics history is not available yet.",
  },
  {
    slug: "plausible",
    name: "Plausible",
    mark: "plausible",
    checked: CHECKED,
    sources: [
      { label: "plausible.io (plans and features)", url: "https://plausible.io/" },
      { label: "Plausible billing FAQ", url: "https://plausible.io/docs/billing" },
      { label: "Plausible: lightweight web analytics", url: "https://plausible.io/lightweight-web-analytics" },
    ],
    description: "Looking for a Plausible alternative? Compare LogBeam and Plausible on price per event, funnels, revenue attribution, MCP and AI crawler tracking.",
    lead: "Plausible and LogBeam are both cookie-free and lightweight. They differ in what each plan includes, revenue from payment providers, and AI crawler reports.",
    them: {
      price: "$9 a month for up to 10k monthly pageviews and one site (Starter)",
      trial: "30 days, no credit card",
      cookies: "No cookies, no cookie banner required",
      script: "2.5 KB, by Plausible's own measure",
      funnels: "Business plan ($19 a month and up)",
      revenue: "Revenue goals; ecommerce revenue attribution on the Business plan",
      ai: "MCP integration, with an hourly call limit per plan",
      crawlers: "Not stated; bots are filtered out",
      hosting: "In the EU, on European-owned infrastructure",
    },
    theirStrengths: [
      "It is open source, and you can host it yourself.",
      "Data stays on European-owned infrastructure.",
      "A 30-day trial.",
    ],
    ourStrengths: [
      "Every feature on every plan: funnels, revenue attribution and MCP start at $9.",
      "More events for the price: 300K a month on the first plan.",
      "Webhooks from Stripe, Dodo Payments and Polar, refunds included.",
      "AI crawler visits reported from your own server.",
      "Product mode for signed-in users across visits, when you need it.",
    ],
    switching: "Import your Plausible history from the site's settings (Import data), then swap the tag.",
  },
  {
    slug: "fathom",
    name: "Fathom",
    mark: "fathom",
    checked: CHECKED,
    sources: [
      { label: "Fathom pricing", url: "https://usefathom.com/pricing" },
      { label: "usefathom.com", url: "https://usefathom.com/" },
      { label: "Fathom API reference (llms.txt)", url: "https://usefathom.com/api/llms.txt" },
    ],
    description: "Looking for a Fathom Analytics alternative? Compare LogBeam and Fathom on price, free trial, funnels, revenue attribution, MCP and AI crawlers.",
    lead: "Fathom and LogBeam both skip cookies and put every feature on every plan. LogBeam adds funnels, payment-provider revenue, an MCP server and AI crawler reports.",
    them: {
      price: "$15 a month for up to 100,000 monthly pageviews and 50 sites",
      trial: "7 days, card required",
      cookies: "No cookies, no consent banner required",
      script: "Not stated (described as lightweight)",
      funnels: "Not stated",
      revenue: "Event and revenue tracking on every plan",
      ai: "Not stated; a REST API with tokens",
      crawlers: "Not stated; bots are filtered out",
      hosting: "EU traffic routed through European-owned infrastructure",
    },
    theirStrengths: ["50 sites and unlimited team members on every plan.", "EU traffic is routed through European-owned infrastructure.", "100,000 pageviews on the first plan."],
    ourStrengths: [
      "A trial with no card, and a lower starting price.",
      "Funnels with time-to-finish windows.",
      "Revenue from Stripe, Dodo Payments and Polar matched to the visit, refunds included.",
      "An MCP server for Claude, Cursor and other assistants.",
      "AI crawler visits reported from your own server.",
    ],
    switching: "Add the LogBeam tag next to Fathom's and compare a week side by side, then remove the old one. Importing Fathom history is not available yet.",
  },
];

export function competitor(slug: string): Competitor | undefined {
  return COMPETITORS.find((c) => c.slug === slug);
}

export const comparePath = (c: Pick<Competitor, "slug">) => `/compare/${c.slug}`;
export const compareTitle = (c: Pick<Competitor, "name">) => `LogBeam vs ${c.name}`;
