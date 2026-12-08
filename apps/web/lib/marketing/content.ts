/**
 * Words on the landing page, kept apart from layout so copy changes are small diffs. Every claim
 * here is about something LogBeam does today; check the code before adding one.
 */

/** Where the source code lives. The repository must be public before launch for this link to work. */
export const SOURCE_URL = "https://github.com/Tusharjolly21/logbeam";

export const NAV: readonly { href: string; label: string }[] = [
  { href: "#features", label: "Features" },
  { href: "#install", label: "Install" },
  { href: "#pricing", label: "Pricing" },
  { href: "#faq", label: "FAQ" },
];

export const HERO = {
  eyebrow: "Open source web and product analytics",
  title: "See which visits turn into revenue.",
  lead: "LogBeam is privacy-friendly analytics with a script under 2 KB. Follow every visitor from the first click to the paid plan, without cookies.",
  proof: ["Script under 2 KB", "No cookies by default", "Free trial, no card"],
} as const;

export const INSTALL_SNIPPET = `<script defer src="https://cdn.logbeam.io/script.js"
  data-key="lb_live_..."></script>`;

export const TRACK_SNIPPET = `logbeam("track", "signup_completed", { plan: "pro" });`;

export const INSTALL_STEPS: readonly { title: string; body: string }[] = [
  { title: "Add your site", body: "Sign up and add a domain. You get a project key and a one-line snippet." },
  { title: "Paste one line", body: "Put the script in your page head, or install @logbeam/script for React, Next.js, Vue, Svelte or Astro." },
  { title: "Watch it arrive", body: "LogBeam checks for your first event and the dashboard fills in live." },
];

export const FRAMEWORKS = ["HTML", "React", "Next.js", "Vue", "Nuxt", "Svelte", "SvelteKit", "Astro"] as const;

export const PRIVACY_POINTS: readonly string[] = [
  "No cookies or local storage in private mode",
  "IP addresses are never stored",
  "Do Not Track respected by default",
  "Consent mode when you need it",
];

export const FAQ: readonly { q: string; a: string }[] = [
  {
    q: "Do I need a cookie banner?",
    a: "In its default private mode LogBeam sets no cookies and stores nothing on the visitor's device, so it adds nothing to your cookie banner. Visitors are counted with a hash that changes every day, and IP addresses are never written to disk. Product mode, which follows signed-in users across visits, does use local storage, so check what your own rules ask for before turning it on.",
  },
  {
    q: "What counts as an event?",
    a: "A page view, a custom event, an identify call or a revenue event. Properties never multiply the count, and a retried request is not counted twice. Events are pooled across all of your sites.",
  },
  {
    q: "What happens if I go over my plan?",
    a: "We email you at 80% and 100%. We keep collecting for a while past the limit so nothing is lost on a busy day, then pause collection until the month resets or you upgrade. There are no surprise overage charges.",
  },
  {
    q: "Can I host it myself?",
    a: "Yes. LogBeam is open source under the MIT license. The cloud version runs the same code, so you can move between them.",
  },
  {
    q: "How does revenue attribution work?",
    a: "Connect Stripe, Dodo Payments or Polar with a webhook. Each purchase and refund is matched to the visitor and the source that brought them, so you see revenue per channel, page and campaign.",
  },
  {
    q: "Which AI assistants can read my analytics?",
    a: "Any assistant that supports MCP, such as Claude, Claude Code and Cursor. Create an access token, paste the setup line, and ask questions in plain words. Tokens can be read only, or allowed to add goals, funnels and chart notes.",
  },
  {
    q: "Is every feature on every plan?",
    a: "Yes. Plans differ only in monthly events, sites, team seats and how long data is kept.",
  },
];

/** The long tail under the feature grid. Each one ships today. */
export const MORE_FEATURES: readonly string[] = [
  "Custom events with properties",
  "UTM campaigns, sources and referrers",
  "Sessions and visitor journeys",
  "Filters on every report",
  "Notes on the chart",
  "Public share links",
  "Single-page app routing built in",
  "Serve the script from your own domain",
  "Usage alerts at 80% and 100%",
  "Pages, countries, devices, browsers and OS",
  "Ranges up to 24 months",
  "A first-event check while you install",
];
