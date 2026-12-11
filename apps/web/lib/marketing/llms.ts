import type { PlanCatalog } from "@logbeam/billing";
import { siteUrl } from "../site-metadata";
import { FAQ, MORE_FEATURES, PRIVACY_POINTS } from "./content";
import { formatPrice, pricingView } from "./pricing";
import { publicPages } from "./public-pages";
import { HOME_DESCRIPTION } from "./seo";
import { LAUNCH, WAITLIST_PATH } from "./launch";

type Env = Record<string, string | undefined>;

/** The headline features as the landing page names them, in one line each. Only shipped things. */
export const HEADLINE_FEATURES: readonly string[] = [
  "Realtime: who is on the site now, what they read and the events they fire.",
  "Revenue attribution: Stripe, Dodo Payments and Polar webhooks tie every sale and refund to the visit that earned it.",
  "Goals and funnels: pages and events as goals, lined up into funnels with drop-off per step.",
  "AI crawler tracking: GPTBot, ClaudeBot, PerplexityBot and others, reported from the site's own server.",
  "MCP server: Claude, Claude Code, Cursor or any MCP client can read the analytics; tokens can be read only or allowed to add goals, funnels and chart notes.",
  "Teams: admins and viewers, with weekly or monthly email reports.",
];

/**
 * /llms.txt (llmstxt.org): a plain Markdown summary of LogBeam for AI assistants and answer engines, built
 * from the same data as the landing page so it never says more than the product does.
 */
export function llmsTxt(env: Env, catalog: PlanCatalog): string {
  const base = siteUrl(env).origin;
  const pricing = pricingView(catalog);
  const lines = [
    "# LogBeam",
    "",
    `> ${HOME_DESCRIPTION}`,
    "",
    `LogBeam is a hosted web and product analytics service at ${base}. Sites add one script tag and see visitors, sources, pages, events, goals, funnels and revenue in a dashboard.`,
    "",
    "## Privacy",
    "",
    ...PRIVACY_POINTS.map((p) => `- ${p}`),
    "",
    "## Features",
    "",
    ...HEADLINE_FEATURES.map((f) => `- ${f}`),
    ...MORE_FEATURES.map((f) => `- ${f.title}: ${f.body}`),
    "",
    "## Pricing",
    "",
    `Every feature is on every plan; plans differ in monthly events, sites, seats and data retention. ${pricing.trialDays}-day free trial on any plan: a card is taken at checkout and charged only when the trial ends. Paying yearly gives ${pricing.yearlyMonthsFree} months free.`,
    ...(LAUNCH.waitlist ? ["", `LogBeam opens for new accounts soon. Until then, join the waitlist at ${base}${WAITLIST_PATH}.`] : []),
    "",
    ...pricing.tiers.map(
      (t) =>
        `- ${t.events} events a month: ${formatPrice(t.price.month.totalCents)} a month, ${t.sites} sites, ${t.seats} seats, data kept ${t.retention}`,
    ),
    "",
    "## FAQ",
    "",
    ...FAQ.flatMap((f) => [`### ${f.q}`, "", f.a, ""]),
    "## Pages",
    "",
    ...publicPages().map((p) => `- [${p.name}](${base}${p.path}): ${p.summary}`),
    "",
  ];
  return lines.join("\n");
}
