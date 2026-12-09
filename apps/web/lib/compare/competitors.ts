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
    trial: `${catalog.trial.days} days on any plan, nothing charged until it ends`,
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
    description: "Looking for a Fathom alternative? Compare LogBeam and Fathom Analytics on price, free trial, funnels, revenue attribution, MCP and AI crawlers.",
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
      "A trial twice as long, and a lower starting price.",
      "Funnels with time-to-finish windows.",
      "Revenue from Stripe, Dodo Payments and Polar matched to the visit, refunds included.",
      "An MCP server for Claude, Cursor and other assistants.",
      "AI crawler visits reported from your own server.",
    ],
    switching: "Add the LogBeam tag next to Fathom's and compare a week side by side, then remove the old one. Importing Fathom history is not available yet.",
  },
  {
    slug: "posthog",
    name: "PostHog",
    mark: "posthog",
    checked: CHECKED,
    sources: [
      { label: "PostHog pricing", url: "https://posthog.com/pricing" },
      { label: "PostHog web analytics pricing", url: "https://posthog.com/web-analytics/pricing" },
      { label: "PostHog FAQ", url: "https://posthog.com/faq" },
      { label: "How to do cookieless tracking with PostHog", url: "https://posthog.com/tutorials/cookieless-tracking" },
    ],
    description: "Looking for a PostHog alternative for web analytics? Compare LogBeam and PostHog on cookies, script, pricing, revenue attribution, MCP and AI crawlers.",
    lead: "PostHog is a big product suite: analytics, session replay, feature flags and more. LogBeam does web and product analytics only, without cookies, and ties visits to revenue.",
    them: {
      price: "1,000,000 events a month free, then from $0.00005 per event",
      trial: "No trial needed: a free tier every month, no card",
      cookies: "Stores a first-party cookie by default; a cookieless mode can be turned on",
      script: "Not stated for posthog-js",
      funnels: "Funnels in Product analytics, within the free allowance",
      revenue: "Query Stripe and other sources alongside events with SQL",
      ai: "A free, hosted MCP server",
      crawlers: "Not stated",
      hosting: "PostHog Cloud US or EU (Frankfurt), chosen at sign-up",
    },
    theirStrengths: [
      "A large free tier: a million events a month without a card.",
      "Session replay, feature flags, experiments and surveys in the same tool.",
      "Its core is open source, and you choose US or EU hosting.",
    ],
    ourStrengths: [
      "No cookies in the default mode, with nothing to turn on.",
      "A script under 2 KB that loads after your page.",
      "One calm dashboard for marketing sites, not a product suite to learn.",
      "Revenue from Stripe, Dodo Payments and Polar tied to the visit that earned it, without SQL.",
      "AI crawler visits and an AI search report for traffic from ChatGPT, Claude and Perplexity.",
    ],
    switching: "Import your PostHog history from the site's settings (Import data), then swap the snippet.",
  },
  {
    slug: "umami",
    name: "Umami",
    mark: "umami",
    checked: CHECKED,
    sources: [
      { label: "Umami pricing", url: "https://umami.is/pricing" },
      { label: "Umami platform", url: "https://umami.is/platform" },
      { label: "Umami vs. Google Analytics", url: "https://umami.is/compare/google-analytics" },
    ],
    description: "Looking for an Umami alternative? Compare LogBeam and Umami Cloud on price, free trial, cookies, revenue attribution, MCP and AI crawler tracking.",
    lead: "Umami and LogBeam are both small, cookie-free and simple. Umami is open source with a free hobby plan; LogBeam adds payment-provider revenue and AI crawler reports.",
    them: {
      price: "Hobby is free up to 100K events a month; Pro is $20 a month for 1 million events",
      trial: "14 days on Pro and Business",
      cookies: "No cookies, so no cookie banner required",
      script: "Under 2 KB",
      funnels: "Funnel analysis",
      revenue: "Revenue and attribution reports",
      ai: "MCP access on Pro and above",
      crawlers: "Not stated",
      hosting: "Umami Cloud servers in the US and EU",
    },
    theirStrengths: [
      "A free Hobby plan for up to 100K events a month.",
      "It is open source (MIT), and free to host yourself.",
      "Session replays and heatmaps on its Business plan.",
    ],
    ourStrengths: [
      "A free trial on any plan, and every feature on every plan from $9 a month.",
      "Webhooks from Stripe, Dodo Payments and Polar, refunds included.",
      "AI crawler visits reported from your own server, next to an AI search report.",
      "Funnels with time-to-finish windows.",
      "Product mode for signed-in users across visits, when you need it.",
    ],
    switching: "Import your Umami history from the site's settings (Import data), then swap the tag.",
  },
  {
    slug: "matomo",
    name: "Matomo",
    mark: "matomo",
    checked: CHECKED,
    sources: [
      { label: "Matomo pricing", url: "https://matomo.org/pricing/" },
      { label: "Matomo features", url: "https://matomo.org/features/" },
      { label: "Matomo AI traffic analytics", url: "https://matomo.org/features/ai-traffic-analytics/" },
      { label: "Matomo conversion tracking", url: "https://matomo.org/features/conversion-tracking-software/" },
    ],
    description: "Looking for a Matomo alternative? Compare LogBeam and Matomo Cloud on price, cookies, script, funnels, revenue, MCP and AI traffic, side by side.",
    lead: "Matomo is a full Google Analytics replacement you can host yourself. LogBeam is a much smaller hosted tool with no cookies by default and one simple dashboard.",
    them: {
      price: "Cloud from 29 a month (excl. tax) for 50,000 hits; On-Premise is free to host yourself",
      trial: "21 days on Cloud, no card",
      cookies: "First-party cookies by default; a cookieless option can be turned on",
      script: "Not stated",
      funnels: "Conversion funnels",
      revenue: "Ecommerce tracking: orders, revenue, average order value, abandoned carts",
      ai: "Matomo MCP for ChatGPT, Claude and other assistants",
      crawlers: "AI agent and chatbot reports; some need server-side setup, and indexing or training crawlers are excluded",
      hosting: "Cloud in Frankfurt, Germany, with backups in Dublin, Ireland",
    },
    theirStrengths: [
      "Open source (GPL), and free to host on your own servers.",
      "A very wide feature set, from heatmaps to tag management.",
      "Unsampled reports and full data ownership.",
    ],
    ourStrengths: [
      "No cookies in the default mode, with nothing to configure.",
      "A script under 2 KB that loads after your page.",
      "One calm dashboard instead of dozens of reports.",
      "Revenue from Stripe, Dodo Payments and Polar tied to the visit that earned it, with no ecommerce tagging.",
      "AI crawlers counted from your own server, training and search bots like GPTBot and ClaudeBot included.",
    ],
    switching: "Add the LogBeam tag next to Matomo's and run both for a few weeks before you remove the old one. Importing Matomo history is not available yet.",
  },
  {
    slug: "simple-analytics",
    name: "Simple Analytics",
    mark: "simpleanalytics",
    checked: CHECKED,
    sources: [
      { label: "Simple Analytics pricing", url: "https://www.simpleanalytics.com/pricing" },
      { label: "Simple Analytics docs", url: "https://docs.simpleanalytics.com/" },
      { label: "Simple Analytics light script", url: "https://docs.simpleanalytics.com/light" },
      { label: "Simple Analytics changelog", url: "https://www.simpleanalytics.com/changelog" },
    ],
    description: "Looking for a Simple Analytics alternative? Compare LogBeam and Simple Analytics on price, trial, script size, revenue attribution, MCP and AI crawlers.",
    lead: "Simple Analytics and LogBeam both skip cookies and keep the dashboard to one page. LogBeam adds funnels, payment-provider revenue and AI crawler reports.",
    them: {
      price: "$20 a month for 100k pageviews; a free plan for hobby sites with a badge",
      trial: "14 days, no card",
      cookies: "No cookies",
      script: "4.7 KB gzipped (a 2 KB light version without events)",
      funnels: "Goals (formerly called funnels)",
      revenue: "Not stated",
      ai: "An AI assistant and an MCP server",
      crawlers: "Not stated; bots are detected and filtered",
      hosting: "In the EU, with primary infrastructure in the Netherlands",
    },
    theirStrengths: [
      "A free plan for hobby sites.",
      "Data stored in the EU, with primary infrastructure in the Netherlands.",
      "A built-in AI assistant for questions about your stats.",
    ],
    ourStrengths: [
      "A lower starting price, with 300K events on the first plan.",
      "A script under 2 KB with events and single-page apps included.",
      "Funnels with ordered steps and time-to-finish windows.",
      "Revenue from Stripe, Dodo Payments and Polar matched to the visit, refunds included.",
      "AI crawler visits reported from your own server.",
    ],
    switching: "Add the LogBeam tag next to Simple Analytics' and compare a week side by side, then remove the old one. Importing Simple Analytics history is not available yet.",
  },
];

export function competitor(slug: string): Competitor | undefined {
  return COMPETITORS.find((c) => c.slug === slug);
}

export const comparePath = (c: Pick<Competitor, "slug">) => `/compare/${c.slug}`;
export const compareTitle = (c: Pick<Competitor, "name">) => `LogBeam vs ${c.name}`;
