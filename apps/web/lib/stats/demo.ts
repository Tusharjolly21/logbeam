import type { StoredEvent } from "./memory";
import { parseProps } from "./props";
import { demoIdentity } from "../persons/demo";

/** Small deterministic PRNG so demo data is stable across reloads. */
function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}

const PAGES = ["/", "/pricing", "/blog/cookieless-analytics", "/docs", "/docs/install", "/blog/utm-guide", "/signup", "/about", "/changelog", "/blog/ga4-alternative"];
const PAGE_WEIGHTS = [30, 14, 10, 9, 7, 6, 6, 3, 3, 2];
const REFERRERS = ["", "www.google.com", "news.ycombinator.com", "x.com", "www.reddit.com", "github.com", "duckduckgo.com", "www.linkedin.com", "chatgpt.com"];
const REF_WEIGHTS = [34, 30, 9, 7, 6, 5, 4, 3, 2];

const COUNTRIES = ["US", "DE", "GB", "IN", "FR", "CA", "NL", "BR", "AU", "ES", "JP", ""];
const COUNTRY_WEIGHTS = [32, 11, 9, 9, 6, 5, 4, 4, 3, 3, 2, 2];
/** [region, city, weight] by country, for the Regions and Cities tabs. */
const PLACES: Record<string, [string, string, number][]> = {
  US: [["California", "San Francisco", 9], ["New York", "New York", 8], ["California", "Los Angeles", 5], ["Texas", "Austin", 4], ["Washington", "Seattle", 4], ["Illinois", "Chicago", 3], ["Massachusetts", "Boston", 3]],
  DE: [["Berlin", "Berlin", 6], ["Bavaria", "Munich", 4], ["Hamburg", "Hamburg", 3], ["Hesse", "Frankfurt am Main", 2]],
  GB: [["England", "London", 10], ["England", "Manchester", 3], ["Scotland", "Edinburgh", 2]],
  IN: [["Karnataka", "Bengaluru", 8], ["Maharashtra", "Mumbai", 6], ["Delhi", "New Delhi", 5], ["Telangana", "Hyderabad", 4], ["Maharashtra", "Pune", 3]],
  FR: [["Île-de-France", "Paris", 7], ["Auvergne-Rhône-Alpes", "Lyon", 2]],
  CA: [["Ontario", "Toronto", 5], ["British Columbia", "Vancouver", 3], ["Quebec", "Montreal", 2]],
  NL: [["North Holland", "Amsterdam", 5], ["South Holland", "Rotterdam", 2]],
  BR: [["São Paulo", "São Paulo", 5], ["Rio de Janeiro", "Rio de Janeiro", 2]],
  AU: [["New South Wales", "Sydney", 4], ["Victoria", "Melbourne", 3]],
  ES: [["Madrid", "Madrid", 3], ["Catalonia", "Barcelona", 3]],
  JP: [["Tokyo", "Tokyo", 5], ["Osaka", "Osaka", 2]],
};

/**
 * A visitor's region and city, picked from their country by a hash of their id. It draws nothing from the
 * shared generator, so every other number in the sample data stays as it was. About one in twenty is unknown.
 */
export function demoPlace(country: string, visitor: string): { region: string; city: string } {
  const places = PLACES[country];
  let h = 2166136261;
  for (let i = 0; i < visitor.length; i++) h = Math.imul(h ^ visitor.charCodeAt(i), 16777619) >>> 0;
  const r = h / 2 ** 32;
  if (!places || r < 0.05) return { region: "", city: "" };
  const [region, city] = pick(places, places.map((p) => p[2]), (r - 0.05) / 0.95);
  return { region, city };
}

/** [device, browser, os] combinations, so the three breakdowns stay consistent with each other. */
const CLIENTS: [string, string, string][] = [
  ["desktop", "Chrome", "Windows"],
  ["desktop", "Chrome", "macOS"],
  ["desktop", "Safari", "macOS"],
  ["desktop", "Firefox", "Windows"],
  ["desktop", "Edge", "Windows"],
  ["desktop", "Firefox", "Linux"],
  ["mobile", "Safari", "iOS"],
  ["mobile", "Chrome", "Android"],
  ["mobile", "Samsung Internet", "Android"],
  ["tablet", "Safari", "iOS"],
];
const CLIENT_WEIGHTS = [22, 14, 10, 5, 5, 3, 20, 14, 3, 4];
/** Campaign traffic: [utm_source, utm_medium, utm_campaign]. Most visits carry no UTM tags. */
const CAMPAIGNS: ([string, string, string] | null)[] = [
  null,
  ["newsletter", "email", "december-launch"],
  ["twitter", "social", "december-launch"],
  ["producthunt", "referral", "launch-day"],
  ["google", "cpc", "brand"],
];
const CAMPAIGN_WEIGHTS = [82, 6, 5, 4, 3];

/** Custom events a page view may trigger: [chance, event name, property choices]. */
const EVENTS: Record<string, [number, string, Record<string, [string[], number[]]>][]> = {
  "/": [[0.12, "cta_click", { location: [["hero", "nav", "footer"], [6, 3, 1]] }]],
  "/pricing": [[0.18, "cta_click", { location: [["pricing_table", "nav"], [8, 2]] }]],
  "/signup": [[0.45, "signup", { plan: [["free", "pro", "team"], [14, 5, 1]], method: [["email", "google"], [6, 4]] }]],
  "/docs/install": [[0.25, "copy_snippet", { framework: [["nextjs", "react", "html", "vue", "astro"], [9, 5, 3, 2, 1]] }]],
  "/blog/utm-guide": [[0.06, "outbound_click", { url: [["https://github.com/logbeam/logbeam"], [1]] }]],
  "/docs": [[0.08, "file_download", { url: [["https://example.com/files/setup-guide.pdf", "https://example.com/files/logbeam-brand.zip"], [3, 1]] }]],
};

function pick<T>(items: T[], weights: number[], r: number): T {
  const total = weights.reduce((a, b) => a + b, 0);
  let x = r * total;
  for (let i = 0; i < items.length; i++) {
    x -= weights[i]!;
    if (x < 0) return items[i]!;
  }
  return items[items.length - 1]!;
}

interface DemoVisitor {
  id: string;
  country: string;
  client: [string, string, string];
}

/** A number in [0, 1) from a few integers, without touching the shared generator. */
function hash01(...parts: number[]): number {
  let h = 2166136261;
  for (const p of parts) h = Math.imul(h ^ (p + 0x9e3779b9), 16777619) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 3266489909) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32;
}

/** About one visitor in five likes the site enough to come back now and then. */
const loyal = (who: DemoVisitor): boolean => hash01(...[...who.id].map((c) => c.charCodeAt(0))) < 0.2;

/**
 * Over a quarter of each day's visits are by a loyal visitor from the last two weeks, so
 * the sample has returning visitors (they keep their country and device). Null for a first-time visitor, and when no
 * loyal pick is free today.
 */
function returningVisitor(seen: readonly DemoVisitor[][], d: number, v: number, used: ReadonlySet<string>): DemoVisitor | null {
  if (d === 0 || hash01(d, v, 1) >= 0.28) return null;
  for (let attempt = 0; attempt < 6; attempt++) {
    const lag = 1 + Math.floor(hash01(d, v, 2, attempt) ** 1.5 * Math.min(d, 14));
    const day = seen[d - lag]!;
    const who = day[Math.floor(hash01(d, v, 3, attempt) * day.length)];
    if (who && loyal(who) && !used.has(who.id)) return who;
  }
  return null;
}

/** How many days of history the sample data has. */
export const DEMO_DAYS = 90;

/** The UTC day the sample history starts on: when the demo site "started counting". */
export function demoHistoryStart(now: Date = new Date(), days = DEMO_DAYS): Date {
  const dayMs = 86_400_000;
  return new Date((Math.floor(now.getTime() / dayMs) - days + 1) * dayMs);
}

/** About 90 days of plausible pageviews and custom events for one site, ending at `now`. */
export function demoEvents(siteId: string, now: Date = new Date(), days = DEMO_DAYS): StoredEvent[] {
  const rand = rng(42);
  const out: StoredEvent[] = [];
  const end = now.getTime();
  const dayMs = 86_400_000;
  const firstDay = demoHistoryStart(now, days).getTime() / dayMs;
  let n = 0;
  const seen: DemoVisitor[][] = [];
  for (let d = 0; d < days; d++) {
    const dayStart = (firstDay + d) * dayMs;
    const weekday = new Date(dayStart).getUTCDay();
    const growth = 1 + d / days;
    const visitors = Math.round((weekday === 0 || weekday === 6 ? 70 : 120) * growth * (0.8 + rand() * 0.4));
    const today: DemoVisitor[] = [];
    const used = new Set<string>();
    for (let v = 0; v < visitors; v++) {
      const referrer = pick(REFERRERS, REF_WEIGHTS, rand());
      const drawn: DemoVisitor = { id: `v${d}-${v}`, country: pick(COUNTRIES, COUNTRY_WEIGHTS, rand()), client: pick(CLIENTS, CLIENT_WEIGHTS, rand()) };
      // Some visits are by someone who came before (see returningVisitor); the draws above still happen, so the rest stays the same.
      const back = returningVisitor(seen, d, v, used);
      const who = back ?? drawn;
      used.add(who.id);
      today.push(who);
      const visitor = who.id;
      const country = who.country;
      const [device, browser, os] = who.client;
      const campaign = pick(CAMPAIGNS, CAMPAIGN_WEIGHTS, rand());
      const utm: Record<string, string> = campaign ? { utm_source: campaign[0], utm_medium: campaign[1], utm_campaign: campaign[2] } : {};
      // Traffic peaks in the afternoon UTC.
      let t = dayStart + Math.floor((6 + rand() * 16) * 3_600_000);
      const views = 1 + Math.floor(rand() * rand() * 5);
      const id = () => `00000000-0000-4000-8000-${(++n).toString(16).padStart(12, "0")}`;
      for (let p = 0; p < views && t < end; p++) {
        const view: StoredEvent = {
          event_id: id(),
          site_id: siteId,
          ts: new Date(t).toISOString(),
          type: "pageview",
          name: "page_view",
          host: "example.com",
          path: pick(PAGES, PAGE_WEIGHTS, rand()),
          referrer: p === 0 ? referrer : "example.com",
          // UTM tags are only on the landing URL.
          utm: p === 0 ? utm : {},
          country,
          ...demoPlace(country, visitor),
          device,
          browser,
          os,
          visitor_id: visitor,
          props: "{}",
        };
        out.push(view);
        for (const [chance, name, choices] of EVENTS[view.path] ?? []) {
          const at = t + 5_000 + Math.floor(rand() * 60_000);
          if (rand() >= chance || at >= end) continue;
          const props = Object.fromEntries(Object.entries(choices).map(([k, [values, weights]]) => [k, pick(values, weights, rand())]));
          out.push({ ...view, event_id: id(), ts: new Date(at).toISOString(), type: "event", name, referrer: "", utm: {}, props: JSON.stringify(props) });
        }
        t += Math.floor(rand() * 240_000);
      }
    }
    seen.push(today);
  }
  // The launch comes after the everyday traffic, so the generators below draw the same numbers for the views above.
  const views = [...out, ...demoLaunch(siteId, end)];
  return [...views, ...demoRevenue(views, end), ...demoVitals(views, end), ...demoScroll(views, end), ...demoProblems(views, end)];
}

/** Where launch visitors go after the post: most leave, some look at pricing and sign up. */
const LAUNCH_NEXT = ["/pricing", "/", "/docs", "/signup"];
const LAUNCH_NEXT_WEIGHTS = [5, 3, 2, 2];

/**
 * A Hacker News launch two days ago: a front-page post on the blog sends a burst of visitors that peaks within
 * the first hours and fades over the day, so the explainer, alerts and launch mode have something to show.
 * Uses its own generator, so the everyday traffic stays the same.
 */
export function demoLaunch(siteId: string, end: number, daysAgo = 2): StoredEvent[] {
  const rand = rng(1337);
  const dayMs = 86_400_000;
  const start = (Math.floor(end / dayMs) - daysAgo) * dayMs + 14 * 3_600_000;
  if (start >= end) return [];
  const out: StoredEvent[] = [];
  let n = 0;
  const visitors = 760;
  for (let v = 0; v < visitors; v++) {
    // Arrivals fall off exponentially, half within about three hours.
    let t = start + Math.floor(-Math.log(1 - rand()) * 4.5 * 3_600_000);
    if (t >= end) continue;
    const country = pick(COUNTRIES, [40, 9, 10, 8, 5, 7, 4, 2, 4, 3, 3, 1], rand());
    const [device, browser, os] = pick(CLIENTS, [26, 20, 14, 8, 3, 7, 12, 6, 1, 3], rand());
    const views = 1 + Math.floor(rand() * rand() * 4);
    for (let p = 0; p < views && t < end; p++) {
      const path = p === 0 ? "/blog/cookieless-analytics" : pick(LAUNCH_NEXT, LAUNCH_NEXT_WEIGHTS, rand());
      const view: StoredEvent = {
        event_id: `00000000-0000-4000-c000-${(++n).toString(16).padStart(12, "0")}`,
        site_id: siteId,
        ts: new Date(t).toISOString(),
        type: "pageview",
        name: "page_view",
        host: "example.com",
        path,
        referrer: p === 0 ? "news.ycombinator.com" : "example.com",
        utm: {},
        country,
        ...demoPlace(country, `hn-${v}`),
        device,
        browser,
        os,
        visitor_id: `hn-${v}`,
        props: "{}",
      };
      out.push(view);
      if (path === "/signup" && rand() < 0.5 && t + 40_000 < end) {
        const plan = pick(["free", "pro", "team"], [12, 6, 1], rand());
        out.push({ ...view, event_id: `00000000-0000-4000-c000-${(++n).toString(16).padStart(12, "0")}`, ts: new Date(t + 40_000).toISOString(), type: "event", name: "signup", referrer: "", props: JSON.stringify({ plan, method: "email" }) });
      }
      t += 20_000 + Math.floor(rand() * 150_000);
    }
  }
  return out;
}

const PLAN_CENTS: Record<string, number> = { pro: 1900, team: 4900 };

/**
 * Server-sent purchases for some sign-ups on a paid plan, a few refunds and the odd euro order.
 * Uses its own generator, so adding it did not change the sample page views above.
 */
function demoRevenue(events: readonly StoredEvent[], end: number): StoredEvent[] {
  const rand = rng(7);
  const out: StoredEvent[] = [];
  let n = 0;
  for (const ev of events) {
    if (ev.type !== "event" || ev.name !== "signup") continue;
    const plan = parseProps(ev.props).plan;
    const cents = typeof plan === "string" ? PLAN_CENTS[plan] : undefined;
    if (!cents || rand() >= 0.55) continue;
    const at = Date.parse(ev.ts) + (2 + Math.floor(rand() * 38)) * 60_000;
    if (at >= end) continue;
    const euro = rand() < 0.06;
    const order = `ord_${(++n).toString().padStart(5, "0")}`;
    const base = { ...ev, referrer: "", utm: {}, user_id: `u_${ev.visitor_id}` };
    const payment = (type: "purchase" | "refund", t: number, suffix: string): StoredEvent => ({
      ...base,
      event_id: `00000000-0000-4000-9000-${n.toString(16).padStart(11, "0")}${suffix}`,
      ts: new Date(t).toISOString(),
      type,
      name: type,
      // Who paid, as a payment provider reports it: the buyer's own name and email.
      props: JSON.stringify({
        amount_cents: euro ? Math.round(cents * 0.92) : cents,
        currency: euro ? "EUR" : "USD",
        order_id: order,
        plan,
        ...demoPayer(base.user_id),
        // Half the euro buyers pay through a provider that settles in dollars and says what each sale is worth (as
        // Dodo does); the other half's provider does not, so those stay out of the dollar totals.
        ...(euro && type === "purchase" && n % 2 === 0 ? { base_amount_cents: cents, base_currency: "USD" } : {}),
      }),
    });
    out.push(payment("purchase", at, "a"));
    const refundAt = at + (1 + Math.floor(rand() * 5)) * 3_600_000;
    if (rand() < 0.08 && refundAt < end) out.push(payment("refund", refundAt, "b"));
  }
  return out;
}

/** A demo payment's payer: most buyers pay under their own name; about one in six types it short at checkout ("A. Okafor"). */
function demoPayer(userId: string): { payer_name: string; payer_email: string } {
  const { name, email } = demoIdentity(userId);
  const [first, last] = name.split(" ");
  let h = 0;
  for (let i = 0; i < userId.length; i++) h = (h * 31 + userId.charCodeAt(i)) >>> 0;
  return { payer_name: h % 6 === 0 ? `${first![0]}. ${last}` : name, payer_email: email };
}

/** Extra time to the largest paint by page: blog posts have big images, docs have code blocks. */
const LCP_EXTRA: Record<string, number> = { "/": 700, "/pricing": 450, "/docs": 500, "/docs/install": 550, "/blog/cookieless-analytics": 1300, "/blog/utm-guide": 1100, "/blog/ga4-alternative": 1200 };

/**
 * Web vitals for about half of the page views (the vitals add-on is optional), with phones slower
 * than desktops and image-heavy blog posts slowest. Uses its own generator, so the page views above
 * stay the same.
 */
function demoVitals(views: readonly StoredEvent[], end: number): StoredEvent[] {
  const rand = rng(1907);
  // Log-normal spread around a typical value.
  const spread = (typical: number, sigma: number) => typical * Math.exp(sigma * Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand()));
  const out: StoredEvent[] = [];
  let n = 0;
  for (const view of views) {
    if (view.type !== "pageview" || rand() >= 0.55) continue;
    const at = Date.parse(view.ts) + 20_000 + Math.floor(rand() * 100_000);
    if (at >= end) continue;
    const slow = view.device === "mobile" ? 1.7 : view.device === "tablet" ? 1.3 : 1;
    const ttfb = spread(170 * slow, 0.5);
    const fcp = ttfb + spread(650 * slow, 0.35);
    const lcp = fcp + spread((LCP_EXTRA[view.path] ?? 300) * slow, 0.45);
    const cls = spread((view.path.startsWith("/blog/") ? 0.07 : 0.02) * slow, 0.8);
    const props: Record<string, number> = { lcp: Math.round(lcp), cls: Math.round(cls * 10_000) / 10_000, fcp: Math.round(fcp), ttfb: Math.round(ttfb) };
    if (rand() < 0.6) props.inp = Math.round(spread(95 * slow, 0.6));
    out.push({ ...view, event_id: `00000000-0000-4000-a000-${(++n).toString(16).padStart(12, "0")}`, ts: new Date(at).toISOString(), type: "vitals", name: "web_vitals", referrer: "", utm: {}, props: JSON.stringify(props) });
  }
  return out;
}

/** How far visitors typically read each page, in percent: long posts lose readers, sign-up fits the screen. */
const READ_DEPTH: Record<string, number> = { "/": 55, "/pricing": 72, "/docs": 60, "/docs/install": 78, "/blog/cookieless-analytics": 48, "/blog/utm-guide": 52, "/blog/ga4-alternative": 45, "/signup": 100, "/about": 64, "/changelog": 38 };

/** Scroll depth for about 60% of page views, with its own generator so the data above stays the same. */
function demoScroll(views: readonly StoredEvent[], end: number): StoredEvent[] {
  const rand = rng(2711);
  const out: StoredEvent[] = [];
  let n = 0;
  for (const view of views) {
    if (view.type !== "pageview" || rand() >= 0.6) continue;
    const at = Date.parse(view.ts) + 10_000 + Math.floor(rand() * 190_000);
    if (at >= end) continue;
    const typical = READ_DEPTH[view.path] ?? 60;
    const depth = typical >= 100 ? 100 : Math.max(5, Math.min(100, Math.round(typical + (rand() + rand() + rand() - 1.5) * 50)));
    out.push({ ...view, event_id: `00000000-0000-4000-b000-${(++n).toString(16).padStart(12, "0")}`, ts: new Date(at).toISOString(), type: "scroll", name: "scroll_depth", referrer: "", utm: {}, props: JSON.stringify({ depth }) });
  }
  return out;
}

/** Old links that lead nowhere, and the pages or sites that still point at them. */
const BROKEN_LINKS: readonly [path: string, from: readonly string[]][] = [
  ["/blog/launch-week", ["news.ycombinator.com", "/blog/utm-guide", ""]],
  ["/docs/v1/install", ["/docs", "github.com"]],
  ["/pricing-2025", ["google.com", "reddit.com"]],
  ["/careers", ["/about", "linkedin.com"]],
];

/** Where visitors click again and again: a slow button, a picture that looks like a link, a copy button with no feedback. */
const RAGE_SPOTS: Record<string, string> = {
  "/pricing": 'button "Start free trial"',
  "/signup": 'button "Create account"',
  "/": "img.hero-shot",
  "/docs/install": 'button "Copy"',
};

/** Fields people stop at on the sign-up form, most often the password rules. */
const SIGNUP_FIELDS = ["password", "email", "company"];
const SIGNUP_WEIGHTS = [5, 3, 2];

/** Site problems (the problems add-on), with their own generator so the data above stays the same. */
function demoProblems(views: readonly StoredEvent[], end: number): StoredEvent[] {
  const rand = rng(4049);
  const out: StoredEvent[] = [];
  let n = 0;
  const push = (view: StoredEvent, at: number, name: string, path: string, props: Record<string, unknown>) => {
    if (at < end) out.push({ ...view, event_id: `00000000-0000-4000-d000-${(++n).toString(16).padStart(12, "0")}`, ts: new Date(at).toISOString(), type: "problem", name, path, referrer: "", utm: {}, props: JSON.stringify(props) });
  };
  for (const view of views) {
    if (view.type !== "pageview") continue;
    const t = Date.parse(view.ts);
    if (rand() < 0.012) {
      const [path, froms] = BROKEN_LINKS[Math.floor(rand() * BROKEN_LINKS.length)]!;
      const from = froms[Math.floor(rand() * froms.length)]!;
      push(view, t + 2_000, "lb:not_found", path, from ? { from } : {});
    }
    const target = RAGE_SPOTS[view.path];
    if (target && rand() < (view.path === "/pricing" ? 0.03 : 0.012)) push(view, t + 8_000 + Math.floor(rand() * 60_000), "lb:rage_click", view.path, { target, clicks: 3 + Math.floor(rand() * 6) });
    const form = view.path === "/signup" ? "#signup" : view.path === "/" && rand() < 0.06 ? "#newsletter" : null;
    if (!form || (form === "#signup" && rand() >= 0.7)) continue;
    const at = t + 15_000 + Math.floor(rand() * 120_000);
    const leaves = rand() < (form === "#signup" ? 0.42 : 0.2);
    if (leaves || rand() < 0.05) {
      const field = form === "#signup" ? pick(SIGNUP_FIELDS, SIGNUP_WEIGHTS, rand()) : "email";
      push(view, at, "lb:form_left", view.path, { form, field });
      // A few switch tabs and come back to send it.
      if (!leaves) push(view, at + 30_000, "lb:form_sent", view.path, { form, returned: true });
    } else push(view, at, "lb:form_sent", view.path, { form });
  }
  return out;
}
