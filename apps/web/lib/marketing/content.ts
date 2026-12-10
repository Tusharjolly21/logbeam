import { DEMO_LINK } from "../demo/public-demo";
/**
 * Words on the landing page, kept apart from layout so copy changes are small diffs. Every claim
 * here is about something LogBeam does today; check the code before adding one.
 */

import type { MarkId } from "@/lib/icons/brands";

/** Where the source code lives. Linked only once SOURCE_PUBLIC is true. */
export const SOURCE_URL = "https://github.com/Tusharjolly21/logbeam";

/**
 * Whether the repository is public. While it is private, no page says LogBeam is open source, offers to
 * self-host it or links the code (the link would be a GitHub 404). Flip to true when the repository opens.
 */
export const SOURCE_PUBLIC = false;

/** Names of the line icons the landing page uses; components/landing/icon.tsx draws them. */
export type IconName =
  | "globe" | "code" | "pulse" | "tag" | "link" | "route" | "filter" | "note" | "share" | "layers" | "server" | "bell"
  | "calendar" | "check" | "shield" | "coin" | "assistant" | "bulb" | "people" | "clock" | "help" | "chart" | "eye" | "person"
  | "target" | "funnel" | "bot" | "settings" | "branch" | "enter" | "arrow" | "card" | "external"
  | "mail" | "lock" | "key" | "file" | "trash" | "ban" | "inbox";

export const NAV: readonly { href: string; label: string; icon: IconName }[] = [
  { href: "/#features", label: "Features", icon: "layers" },
  { href: DEMO_LINK, label: "Live demo", icon: "eye" },
  { href: "/#install", label: "Install", icon: "code" },
  { href: "/docs", label: "Docs", icon: "file" },
  { href: "/#pricing", label: "Pricing", icon: "card" },
  { href: "/#faq", label: "FAQ", icon: "help" },
];

export const HERO = {
  eyebrow: SOURCE_PUBLIC ? "Open source Google Analytics alternative" : "Privacy-friendly Google Analytics alternative",
  title: "See which visits turn into revenue.",
  lead: "LogBeam is privacy-friendly analytics with a script under 2 KB. Follow every visitor from the first click to the paid plan, without cookies.",
  proof: ["Script under 2 KB", "No cookies by default", "Free trial on any plan"],
} as const;

export const INSTALL_SNIPPET = `<script defer src="https://cdn.logbeam.io/script.js"
  data-key="lb_live_..."></script>`;

export const TRACK_SNIPPET = `logbeam("track", "signup_completed", { plan: "pro" });`;

export const INSTALL_STEPS: readonly { icon: IconName; title: string; body: string }[] = [
  { icon: "globe", title: "Add your site", body: "Sign up and add a domain. You get a project key and a one-line snippet." },
  { icon: "code", title: "Paste one line", body: "Put the script in your page head. The docs show where it goes in Next.js, React, Vue, Nuxt, Svelte and Astro." },
  { icon: "pulse", title: "Watch it arrive", body: "LogBeam checks for your first event and the dashboard fills in live." },
];

/** A product or company the page names, with the logo shown beside it. */
export interface NamedTool {
  id: MarkId;
  label: string;
}

export const FRAMEWORKS: readonly NamedTool[] = [
  { id: "html", label: "HTML" },
  { id: "react", label: "React" },
  { id: "nextjs", label: "Next.js" },
  { id: "vue", label: "Vue" },
  { id: "nuxt", label: "Nuxt" },
  { id: "svelte", label: "Svelte" },
  { id: "svelte", label: "SvelteKit" },
  { id: "astro", label: "Astro" },
];

/** Payment providers that send purchases and refunds to LogBeam by webhook. */
export const PAYMENT_PROVIDERS: readonly NamedTool[] = [
  { id: "stripe", label: "Stripe" },
  { id: "dodo", label: "Dodo Payments" },
  { id: "polar", label: "Polar" },
];

/** AI assistants that can read LogBeam over MCP. */
export const AI_CLIENTS: readonly NamedTool[] = [
  { id: "claude", label: "Claude" },
  { id: "claude", label: "Claude Code" },
  { id: "cursor", label: "Cursor" },
  { id: "mcp", label: "Any MCP client" },
];

/** AI crawlers named on the page, with the company that runs them. */
export const AI_CRAWLERS: readonly NamedTool[] = [
  { id: "chatgpt", label: "GPTBot" },
  { id: "anthropic", label: "ClaudeBot" },
  { id: "perplexity", label: "PerplexityBot" },
  { id: "meta", label: "Meta-ExternalAgent" },
  { id: "amazon", label: "Amazonbot" },
  { id: "apple", label: "Applebot" },
  { id: "bytedance", label: "Bytespider" },
];

export const PRIVACY_POINTS: readonly string[] = [
  "No cookies or local storage in private mode",
  "IP addresses are never stored",
  "Do Not Track respected by default",
  "Consent mode when you need it",
];

const ALL_FAQ: readonly { icon: IconName; q: string; a: string; needsPublicSource?: true }[] = [
  {
    icon: "chart",
    q: "Is LogBeam a good Google Analytics alternative?",
    a: "Yes, for what most sites use Google Analytics for: visitors, page views, sources, UTM campaigns, countries, devices, goals and funnels, live and on one page. LogBeam does it without cookies, and adds revenue per source, traffic from AI assistants and an MCP server so Claude can read your numbers.",
  },
  {
    icon: "shield",
    q: "Do I need a cookie banner?",
    a: "In its default private mode LogBeam sets no cookies and stores nothing on the visitor's device, so it adds nothing to your cookie banner. Visitors are counted with a hash that changes every day, and IP addresses are never written to disk. Product mode, which follows signed-in users across visits, does use local storage, so check what your own rules ask for before turning it on.",
  },
  {
    icon: "eye",
    q: "How does LogBeam count visitors without cookies?",
    a: "Each visit is given an id made from a keyed hash of the day, your site, the visitor's IP address and browser. The day is part of the hash, so the id changes every day and can't follow anyone across days. The IP address is only an input to the hash and is never stored.",
  },
  {
    icon: "lock",
    q: "Is LogBeam GDPR friendly?",
    a: "It is built to be. In private mode it sets no cookies, stores nothing on the visitor's device and never stores IP addresses, which is why most sites run it without a consent banner. Whether you need consent also depends on the rest of your site, so check with your own adviser.",
  },
  {
    icon: "pulse",
    q: "Will the script slow down my site?",
    a: "No. The script is under 2 KB gzipped and loads with defer, so it never blocks your page from showing. It counts page views in single-page apps built with Next.js, React, Vue, Nuxt, SvelteKit or Astro without extra code.",
  },
  {
    icon: "route",
    q: "Can I see traffic from ChatGPT, Perplexity and other AI assistants?",
    a: "Yes. Visits that come from ChatGPT, Claude, Perplexity, Gemini, Copilot and other AI assistants are grouped in the AI search report, beside the pages AI crawlers read on your site.",
  },
  {
    icon: "bot",
    q: "Can I track AI crawlers like GPTBot and ClaudeBot?",
    a: "Yes. AI crawlers don't run JavaScript, so no tracking script can see them. Send the requests your server handles to LogBeam with a crawler key, and it shows which AI companies read your site, which pages and why.",
  },
  {
    icon: "inbox",
    q: "Can I import my data from Plausible, Umami or PostHog?",
    a: "Yes. Bring your history over from Plausible, Umami or PostHog, so your charts don't start from zero on the day you switch.",
  },
  {
    icon: "tag",
    q: "What counts as an event?",
    a: "A page view, a custom event, an identify call or a revenue event. Properties never multiply the count, and a retried request is not counted twice. Events are pooled across all of your sites.",
  },
  {
    icon: "card",
    q: "How does the free trial work?",
    // Client components read this file, so the length is written out; marketing.test.ts ties it to the billing catalog.
    a: `Pick any plan and add a card at checkout to start a 14-day free trial with every feature. Nothing is charged until the trial ends; then the plan renews monthly or yearly. Cancel from the Billing page before the trial ends and you pay nothing.`,
  },
  {
    icon: "bell",
    q: "What happens if I go over my plan?",
    a: "We email you at 80% and 100%. We keep collecting for a while past the limit so nothing is lost on a busy day, then pause collection until the month resets or you upgrade. There are no surprise overage charges.",
  },
  {
    icon: "server",
    q: "Can I host it myself?",
    a: "Yes. LogBeam is open source under the MIT license. The cloud version runs the same code, so you can move between them.",
    needsPublicSource: true,
  },
  {
    icon: "coin",
    q: "How does revenue attribution work?",
    a: "Connect Stripe, Dodo Payments or Polar with a webhook. Each purchase and refund is matched to the visitor and the source that brought them, so you see revenue per channel, page and campaign.",
  },
  {
    icon: "assistant",
    q: "Which AI assistants can read my analytics?",
    a: "Any assistant that supports MCP, such as Claude, Claude Code and Cursor. Create an access token, paste the setup line, and ask questions in plain words. Tokens can be read only, or allowed to add goals, funnels and chart notes.",
  },
  {
    icon: "layers",
    q: "Is every feature on every plan?",
    a: "Yes. Plans differ only in monthly events, sites, team seats and how long data is kept.",
  },
];

export const FAQ: readonly { icon: IconName; q: string; a: string }[] = ALL_FAQ.filter((f) => SOURCE_PUBLIC || !f.needsPublicSource).map(({ icon, q, a }) => ({ icon, q, a }));

/** The long tail under the feature grid. Each one ships today. */
/** Sample visitors by country for the landing page's maps. Labelled as sample data wherever it is shown. */
export const WORLD_SAMPLE: readonly { country: string; visitors: number }[] = [
  { country: "US", visitors: 4210 },
  { country: "IN", visitors: 2380 },
  { country: "DE", visitors: 1640 },
  { country: "GB", visitors: 1490 },
  { country: "BR", visitors: 980 },
  { country: "JP", visitors: 860 },
  { country: "CA", visitors: 740 },
  { country: "FR", visitors: 690 },
  { country: "AU", visitors: 520 },
  { country: "NG", visitors: 310 },
  { country: "MX", visitors: 280 },
  { country: "SG", visitors: 240 },
  { country: "ZA", visitors: 160 },
  { country: "ID", visitors: 150 },
];

export const MORE_FEATURES: readonly { icon: IconName; title: string; body: string }[] = [
  { icon: "tag", title: "Custom events", body: "Track sign-ups, clicks and anything else, with properties." },
  { icon: "link", title: "UTM campaigns", body: "Sources, referrers and campaign tags on every visit." },
  { icon: "route", title: "Visitor journeys", body: "Every session and page, in the order it happened." },
  { icon: "filter", title: "Filters everywhere", body: "Slice any report by page, source, country, city or device." },
  { icon: "note", title: "Chart notes", body: "Mark a launch or a post right on the graph." },
  { icon: "share", title: "Share links", body: "A read-only dashboard for anyone with the link." },
  { icon: "layers", title: "Single-page apps", body: "Route changes are counted with no extra code." },
  { icon: "server", title: "Your own domain", body: "Serve the script from your domain if you prefer." },
  { icon: "bell", title: "Usage alerts", body: "An email at 80% and 100% of your plan." },
  { icon: "globe", title: "Every breakdown", body: "Pages, countries, devices, browsers and systems." },
  { icon: "calendar", title: "Long ranges", body: "Look back up to 24 months at a glance." },
  { icon: "check", title: "Install check", body: "See the moment your first event arrives." },
];
