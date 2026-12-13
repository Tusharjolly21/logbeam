import type { Tone } from "../dashboard/marks";
import type { DocSection } from "../docs/guides";
import type { MarkId } from "../icons/brands";
import { AI_CLIENTS, AI_CRAWLERS, PAYMENT_PROVIDERS, type IconName, type NamedTool } from "../marketing/content";

/**
 * One page per headline feature, at /features/<slug>. Each targets the phrase people search for that
 * feature (checked in SE Ranking, Dec 9 2026) and says only what LogBeam ships today: every fact here
 * was read from the code that does it, not from the roadmap.
 */

/** The live demo shown beside the title, from the landing page's feature cards. */
export type FeatureVisual = "realtime" | "revenue" | "funnel" | "crawler" | "ask-ai" | "privacy" | "ai-referrals";

export interface FeatureQuestion {
  icon: IconName;
  q: string;
  a: string;
}

export interface FeaturePoint {
  icon: IconName;
  title: string;
  body: string;
}

export interface FeaturePage {
  slug: string;
  /** Name for the breadcrumb and the share image. */
  name: string;
  /** One or two words, for the footer's narrow column. */
  short: string;
  icon: IconName;
  tone: Tone;
  /** The phrase the page is written for. The title tag and the heading or lead must contain it. */
  keyword: string;
  /** The title tag, without " · LogBeam". */
  metaTitle: string;
  description: string;
  eyebrow: string;
  title: string;
  /** One short line under the name on the share image. */
  tagline: string;
  /** Logo for the share image's pill, when one fits. */
  badge?: MarkId;
  lead: string;
  visual: FeatureVisual;
  /** Products it works with, shown as logo chips. */
  logos?: readonly NamedTool[];
  points: readonly FeaturePoint[];
  sections: readonly DocSection[];
  faq: readonly FeatureQuestion[];
  /** Other feature pages to link to, by slug. */
  related: readonly string[];
  /** Docs or tool pages worth a link, as [label, path]. */
  links: readonly (readonly [string, string])[];
}

const REALTIME: FeaturePage = {
  slug: "realtime-analytics",
  short: "Realtime",
  tagline: "Who is here right now.",
  name: "Realtime",
  icon: "pulse",
  tone: "green",
  keyword: "real-time analytics",
  metaTitle: "Real-time analytics: see who is on your site right now",
  description: "Watch visitors arrive as it happens: the pages they are on, a live feed of page views and events, and where they are. Cookieless, updated every 5 seconds.",
  eyebrow: "Realtime",
  title: "Real-time analytics for your website",
  lead: "See who is on your site right now, what they are reading and the events they fire, as it happens. No cookies, and nothing to set up beyond the script.",
  visual: "realtime",
  points: [
    { icon: "people", title: "Visitors right now", body: "Everyone active in the last 5 minutes, with a bar for each of the last 30 minutes." },
    { icon: "route", title: "A live feed", body: "Page views and custom events land at the top of the feed with the page, country, device and where the visitor came from." },
    { icon: "globe", title: "Where they are", body: "A turning globe lights up the countries your visitors are in, and the pages they are on are listed beside it." },
  ],
  sections: [
    {
      id: "what-you-see",
      icon: "eye",
      title: "What the Realtime tab shows",
      blocks: [
        { kind: "p", text: "The Realtime tab refreshes every 5 seconds while it is open. It shows how many people were active in the last 5 minutes, a minute-by-minute bar for the last 30 minutes, the pages they are on now, the countries they are in, and a feed of everything they do." },
        {
          kind: "list",
          items: [
            "**Live feed.** Each page view and custom event, newest first, with the source that brought the visitor.",
            "**Search and pause.** Search the feed, show only page views or custom events, or pause updates to read a busy moment.",
            "**Quiet when hidden.** Updates stop while the tab is in the background and pick up again when you come back.",
          ],
        },
      ],
    },
    {
      id: "when",
      icon: "clock",
      title: "When real-time analytics helps",
      blocks: [
        {
          kind: "list",
          items: [
            "**Launch days.** Watch a Product Hunt or Hacker News post send people in, and see which page they land on.",
            "**After you ship.** Check that a new page or checkout gets visits and events within minutes of going live.",
            "**Campaigns.** Send an email or post a link and see the first clicks arrive, tagged by source.",
          ],
        },
        { kind: "p", text: "For the bigger picture, the Overview shows the same visits over any range, from today to 24 months." },
      ],
    },
  ],
  faq: [
    { icon: "clock", q: "How often does the realtime view update?", a: "Every 5 seconds while the tab is open. It stops while the tab is hidden and catches up when you come back, and you can pause it yourself." },
    { icon: "eye", q: "Does real-time tracking need cookies?", a: "No. In the default private mode visitors are counted with a hash that changes every day, so the live view works without cookies or anything stored on the visitor's device." },
    { icon: "tag", q: "Can I see custom events live?", a: "Yes. Every event you send with logbeam(\"track\", ...) shows in the live feed as it arrives, and you can filter the feed to custom events only." },
  ],
  related: ["revenue-attribution", "funnel-analysis", "cookieless-analytics"],
  links: [["Install the script", "/docs"]],
};

const REVENUE: FeaturePage = {
  slug: "revenue-attribution",
  short: "Revenue",
  tagline: "Which channel pays.",
  badge: "stripe",
  name: "Revenue attribution",
  icon: "coin",
  tone: "green",
  keyword: "revenue attribution",
  metaTitle: "Revenue attribution for Stripe, Polar and Dodo Payments",
  description: "See which source, campaign and landing page brought paying customers. Connect Stripe, Dodo Payments or Polar and every sale is tied to the visit.",
  eyebrow: "Revenue",
  title: "Revenue attribution: know which channel pays",
  lead: "Connect Stripe, Dodo Payments or Polar. LogBeam ties every sale and refund to the visit that brought the buyer, so you see revenue by source, campaign and landing page, not just visits.",
  visual: "revenue",
  logos: PAYMENT_PROVIDERS,
  points: [
    { icon: "coin", title: "Revenue by channel", body: "Net revenue, purchases and paying customers for every source, UTM campaign and landing page." },
    { icon: "people", title: "Who bought", body: "Open any row to see its buyers by country, device, browser and the page they first landed on." },
    { icon: "ban", title: "Refunds count", body: "A refund is taken off the same channel that earned the sale, so the numbers are net." },
  ],
  sections: [
    {
      id: "how-it-works",
      icon: "route",
      title: "How revenue attribution works",
      blocks: [
        { kind: "p", text: "Your payment provider tells LogBeam about each payment through a signed webhook. The payment carries the visitor's anonymous id, which your page reads from the script and passes to your server when someone starts checkout. LogBeam then credits the payment to that visitor's **first visit in the 30 days before it**: its source, campaign and landing page." },
        {
          kind: "table",
          head: ["Provider", "What LogBeam counts"],
          rows: [
            ["Stripe", "Checkout payments, each paid subscription invoice, and refunds."],
            ["Dodo Payments", "Successful payments and refunds."],
            ["Polar", "Paid orders, including subscription renewals, and refunds."],
          ],
        },
        { kind: "code", label: "Pass the visitor id to checkout", code: `// In the browser, with the "Buy" request:\nconst visitorId = logbeam("visitorId");\n\n// On your server, for Stripe:\nawait stripe.checkout.sessions.create({\n  mode: "payment",\n  line_items: [{ price: "price_…", quantity: 1 }],\n  metadata: { logbeam_visitor_id: visitorId },\n  success_url: "https://…",\n});` },
        { kind: "p", text: "Revenue attribution uses **Product mode**, which keeps an anonymous id in the browser's local storage so a visit last week and a payment today belong to the same person. Payments without an id still count toward your revenue, just without a channel." },
      ],
    },
    {
      id: "what-you-see",
      icon: "chart",
      title: "What you see",
      blocks: [
        {
          kind: "list",
          items: [
            "**Revenue tiles** on the Overview: net revenue, purchases, refunds and paying customers for the range you pick.",
            "**Revenue by source, campaign or landing page**, ranked by net revenue, so ad spend and posts can be judged on money, not clicks.",
            "**A drill-down for every row**: the buyers' countries, devices and browsers.",
            "**Purchase journeys**: the pages and events each buyer went through before paying.",
          ],
        },
      ],
    },
  ],
  faq: [
    { icon: "card", q: "Which payment providers does LogBeam support?", a: "Stripe, Dodo Payments and Polar. Each connects with a webhook and a signing secret, so LogBeam only accepts payments your provider really sent." },
    { icon: "route", q: "Which attribution model does LogBeam use?", a: "First touch: a payment is credited to the visitor's first visit in the 30 days before it. That answers the question most small teams ask: which channel finds the people who end up paying." },
    { icon: "lock", q: "Does revenue attribution need cookies?", a: "It needs Product mode, which stores an anonymous id in local storage, not a cookie. No names or emails are sent. Your site's own rules decide whether that needs consent." },
    { icon: "tag", q: "Does it work with UTM campaigns?", a: "Yes. Revenue can be grouped by UTM campaign, so each newsletter, ad or post is judged by the money it brought in." },
  ],
  related: ["funnel-analysis", "ai-search-analytics", "realtime-analytics"],
  links: [
    ["Connect your payment provider", "/docs/revenue"],
    ["Free UTM builder", "/tools/utm-builder"],
  ],
};

const FUNNELS: FeaturePage = {
  slug: "funnel-analysis",
  short: "Funnels",
  tagline: "Where people drop off.",
  name: "Goals and funnels",
  icon: "funnel",
  tone: "blue",
  keyword: "funnel analysis",
  metaTitle: "Funnel analysis and goals: find where visitors drop off",
  description: "Funnel and drop-off analysis: line up pages and events into 2 to 8 steps and see where people leave, how many finish and how long it takes.",
  eyebrow: "Goals and funnels",
  title: "Funnel analysis that shows where people drop off",
  lead: "Turn pages and events into goals, then line them up into funnels. See how many visitors reach each step, where the rest leave, and how long finishing takes.",
  visual: "funnel",
  points: [
    { icon: "target", title: "Goals", body: "Count any page, or a pattern like /blog/*, and any custom event as a goal, with its conversion rate." },
    { icon: "funnel", title: "Funnels", body: "Two to eight steps, each a page or an event. Every step shows who reached it and who dropped off." },
    { icon: "clock", title: "Time to finish", body: "Let people finish on the same day or within up to 30 days, and see the average time to complete." },
  ],
  sections: [
    {
      id: "how-it-works",
      icon: "funnel",
      title: "How funnel analysis works in LogBeam",
      blocks: [
        { kind: "p", text: "A funnel is an ordered list of steps. Each step is a page (exact, or a pattern where `*` matches one part of the path and `**` any number) or a custom event you send from your site. A visitor counts at a step only after they have done every step before it, in order." },
        {
          kind: "table",
          head: ["Step", "Matches"],
          rows: [
            ["1. Page", "/pricing"],
            ["2. Event", "signup_started"],
            ["3. Event", "signup_completed"],
            ["4. Page", "/app/**"],
          ],
        },
        { kind: "code", label: "Send a custom event", code: `logbeam("track", "signup_completed", { plan: "pro" });` },
        { kind: "p", text: "Funnels that run over several days, such as a trial that ends in a purchase, use Product mode so the same visitor is recognised on each day." },
      ],
    },
    {
      id: "drop-off",
      icon: "chart",
      title: "Drop-off analysis for every step",
      blocks: [
        { kind: "p", text: "Each step shows how many visitors reached it, how many dropped off before the next one and the share that carried on. The biggest drop is the step to fix first: a pricing page nobody leaves for sign-up, or a sign-up form people start and never finish." },
        { kind: "p", text: "Pick a finish window to match how people really buy: the same day for a quick sign-up, up to 30 days for a trial that ends in a purchase. The average time to finish shows how long the whole path takes." },
      ],
    },
    {
      id: "limits",
      icon: "check",
      title: "Goals and funnels at a glance",
      blocks: [
        {
          kind: "list",
          items: [
            "Up to **50 goals** and **20 funnels** per site, on every plan.",
            "Funnels of **2 to 8 steps**, with a finish window of 1, 2, 3, 7, 14 or 30 days.",
            "**Average time to finish**, from the first step to the last.",
            "Open a goal to see the visitors who reached it.",
          ],
        },
      ],
    },
  ],
  faq: [
    { icon: "funnel", q: "What is funnel analysis?", a: "It follows visitors through the steps toward a goal, such as pricing page, sign-up and purchase, and shows how many reach each step. The step with the biggest drop is usually the one to fix first." },
    { icon: "chart", q: "What is drop-off analysis?", a: "It measures how many people leave between two steps of a funnel, such as between visiting pricing and starting sign-up. The drop-off rate is the share who reached one step but not the next." },
    { icon: "tag", q: "Can a funnel step be an event and not a page?", a: "Yes. Each step is either a page or a custom event, so a funnel can mix the two: pricing page, then a signup_started event, then a purchase." },
    { icon: "assistant", q: "Can my AI assistant create funnels?", a: "Yes. With a write token, Claude or another MCP client can create goals and funnels for you, and read their results." },
  ],
  related: ["revenue-attribution", "realtime-analytics", "mcp-analytics"],
  links: [["Install the script", "/docs"]],
};

const COOKIELESS: FeaturePage = {
  slug: "cookieless-analytics",
  short: "Cookieless",
  tagline: "Private by default.",
  name: "Cookieless analytics",
  icon: "shield",
  tone: "teal",
  keyword: "cookieless analytics",
  metaTitle: "Cookieless analytics: count visitors without cookies",
  description: "LogBeam counts visitors with a daily hash instead of cookies. Nothing is stored on the device, IP addresses are never kept, and the script is under 2 KB.",
  eyebrow: "Privacy",
  title: "Cookieless analytics, private by default",
  lead: "LogBeam counts visitors without cookies and without storing anything on their device. IP addresses are never kept, and the script is under 2 KB.",
  visual: "privacy",
  points: [
    { icon: "ban", title: "No cookies", body: "Private mode, the default, sets no cookies and writes nothing to local storage." },
    { icon: "eye", title: "A hash that changes daily", body: "Visitors are told apart by a keyed hash that is new every day, so nobody can be followed across days." },
    { icon: "lock", title: "No IP addresses kept", body: "The IP address is only an input to the hash. It is never written to disk." },
  ],
  sections: [
    {
      id: "how-it-works",
      icon: "eye",
      title: "How LogBeam counts visitors without cookies",
      blocks: [
        { kind: "p", text: "For each request, LogBeam's server makes a keyed hash (HMAC-SHA-256) of the day, your site, the visitor's IP address and their browser's user agent. Two page views with the same hash on the same day are the same visitor. The key is secret, and the day is part of the input, so the id changes at midnight in your site's time zone and cannot be linked to the day before." },
        {
          kind: "list",
          items: [
            "**Nothing on the device.** No cookies and no local storage.",
            "**Clean URLs.** Query strings are dropped before anything is stored, except UTM tags and `ref`, so emails or tokens in links never reach your reports.",
            "**Do Not Track** is respected by default.",
            "**Small and fast.** The script is under 2 KB gzipped and loads with `defer`.",
          ],
        },
      ],
    },
    {
      id: "product-mode",
      icon: "person",
      title: "When you want more: Product mode",
      blocks: [
        { kind: "p", text: "Some questions need to know that Monday's visitor came back on Friday: multi-day funnels, revenue attribution, and following signed-in users. For those, a site can switch to **Product mode**, which keeps an anonymous id in local storage and can link it to your own user id. It is off unless you turn it on, and a consent mode holds tracking until the visitor agrees." },
      ],
    },
  ],
  faq: [
    { icon: "shield", q: "Do I need a cookie banner with LogBeam?", a: "In private mode LogBeam sets no cookies and stores nothing on the visitor's device, so it adds nothing to your cookie banner. Whether you need a banner also depends on the rest of your site, so check with your own adviser." },
    { icon: "chart", q: "Is cookieless analytics accurate?", a: "For visits, page views, sources and conversions, yes: every page view is counted, including from visitors who refuse cookies, which cookie-based tools miss. What it can't do is recognise one person across days, which is what Product mode is for." },
    { icon: "lock", q: "Is LogBeam GDPR friendly?", a: "It is built to be. Private mode sets no cookies, stores nothing on the device and never keeps IP addresses. Whether you need consent also depends on the rest of your site, so check with your own adviser." },
  ],
  related: ["realtime-analytics", "ai-search-analytics", "funnel-analysis"],
  links: [["Privacy policy", "/privacy"]],
};

const AI_SEARCH: FeaturePage = {
  slug: "ai-search-analytics",
  short: "AI search",
  tagline: "Traffic from ChatGPT.",
  badge: "chatgpt",
  name: "AI search",
  icon: "route",
  tone: "purple",
  keyword: "AI search analytics",
  metaTitle: "AI search analytics: track ChatGPT and Perplexity traffic",
  description: "Track the visits ChatGPT, Perplexity, Claude, Gemini and Copilot send you, the URLs they link to, and Google AI Overview clicks from Search Console.",
  eyebrow: "AI search",
  title: "AI search analytics: see the traffic AI assistants send you",
  lead: "People now ask ChatGPT, Claude and Perplexity before they search. LogBeam shows the visits each assistant sends you, the pages they land on, and what those visitors do next.",
  visual: "ai-referrals",
  points: [
    { icon: "route", title: "Visits from each assistant", body: "ChatGPT, Claude, Perplexity, Gemini, Copilot, Meta AI, Grok, DeepSeek, Le Chat and more, each on its own row." },
    { icon: "file", title: "Pages they land on", body: "Which of your pages AI assistants link to, and how many visits each one brings." },
    { icon: "bot", title: "Read, then cited", body: "Next to each page, how often AI crawlers read it, so you can see crawling turn into visits." },
  ],
  sections: [
    {
      id: "how-it-works",
      icon: "route",
      title: "How LogBeam tracks ChatGPT and AI assistant traffic",
      blocks: [
        { kind: "p", text: "When someone clicks a link inside an AI assistant, the visit arrives with that assistant's address as its referrer. LogBeam knows the addresses of 13 assistants and groups their visits in the **AI search** report. Nothing extra to install: it works from the same script." },
        {
          kind: "table",
          head: ["Assistant", "Company"],
          rows: [
            ["ChatGPT", "OpenAI"],
            ["Claude", "Anthropic"],
            ["Perplexity", "Perplexity"],
            ["Gemini", "Google"],
            ["Copilot", "Microsoft"],
            ["Meta AI", "Meta"],
            ["Grok, DeepSeek, Le Chat, You.com, Phind, Poe, Kimi", "Others"],
          ],
        },
        { kind: "p", text: "Add your server's requests with a crawler key and the same report shows which AI crawlers read each page, so you can follow a page from being read by GPTBot to being linked from ChatGPT." },
      ],
    },
    {
      id: "source-urls",
      icon: "file",
      title: "Track Perplexity and ChatGPT source URLs",
      blocks: [
        { kind: "p", text: "The AI search report lists the pages of your site that AI assistants send people to, with the visits each one got. To see one assistant alone, filter the dashboard by source, such as `perplexity.ai`, and the Pages card shows exactly which of your URLs it linked to. Those are the pages Perplexity, ChatGPT or Claude cite as a source and people click: keep them accurate first." },
        { kind: "p", text: "Some assistants also add a tag such as `utm_source=chatgpt.com` to their links. LogBeam keeps it, so those visits show in the **UTM source** tab too, and a visit whose app dropped the referrer can still be found there." },
      ],
    },
    {
      id: "ai-overviews",
      icon: "globe",
      title: "Track Google AI Overview and AI Mode traffic",
      blocks: [
        { kind: "p", text: "A click from a Google [AI Overview](/glossary/ai-overviews) arrives from google.com like any other Google click, so no tracking script can tell it apart. Google reports it only in Search Console. Connect Search Console to a site and the AI search page adds Google's AI answers: impressions and clicks from AI Overviews and AI Mode, and the pages they show, read live from Google." },
        { kind: "p", text: "Google counts AI Overviews and AI Mode together and keeps those numbers from 18 May 2026 on." },
      ],
    },
    {
      id: "use",
      icon: "chart",
      title: "What to do with it",
      blocks: [
        {
          kind: "list",
          items: [
            "Find the pages AI assistants already recommend, and keep them accurate and up to date.",
            "Compare how visitors from ChatGPT convert against Google, with goals and revenue on the same source.",
            "Tag links you share in AI-friendly places with UTM tags, made with the [free UTM builder](/tools/utm-builder), to follow them end to end.",
          ],
        },
      ],
    },
  ],
  faq: [
    { icon: "route", q: "Can I see traffic from ChatGPT in Google Analytics?", a: "Only as a referrer you have to find and group yourself. LogBeam groups visits from 13 AI assistants in one AI search report, with the pages they land on." },
    { icon: "help", q: "Why does some ChatGPT traffic show as direct?", a: "Some apps and browsers drop the referrer when a link is opened, so a share of AI traffic arrives with no source in any analytics tool. The visits LogBeam can attribute are grouped under each assistant." },
    { icon: "bot", q: "What is the difference between AI referrals and AI crawlers?", a: "A referral is a person clicking a link in an AI assistant. A crawler is the AI company's bot reading your page. LogBeam shows both, side by side for each page." },
    { icon: "file", q: "How do I track which of my URLs Perplexity sends people to?", a: "Filter your LogBeam dashboard by the source perplexity.ai. The Pages card then lists every page visitors from Perplexity landed on, with the number of visits, for any date range." },
    { icon: "globe", q: "How do I track traffic from Google AI Overviews?", a: "Only Google Search Console has it, because those clicks look like normal Google clicks to any script. Connect Search Console in LogBeam and the AI search page shows AI Overview and AI Mode impressions and clicks by page." },
  ],
  related: ["ai-crawler-tracking", "mcp-analytics", "revenue-attribution"],
  links: [["How to track AI traffic", "/docs/ai-traffic"], ["Free UTM builder", "/tools/utm-builder"]],
};

const CRAWLERS: FeaturePage = {
  slug: "ai-crawler-tracking",
  short: "AI crawlers",
  tagline: "Which AI reads you.",
  badge: "anthropic",
  name: "AI crawlers",
  icon: "bot",
  tone: "orange",
  keyword: "AI crawlers",
  metaTitle: "AI crawlers: track GPTBot, ClaudeBot and PerplexityBot",
  description: "AI crawler logs without the log files: see which AI crawlers read your site, which pages and why. GPTBot, ClaudeBot, PerplexityBot and 19 more.",
  eyebrow: "AI crawlers",
  title: "See which AI crawlers read your site",
  lead: "GPTBot, ClaudeBot, PerplexityBot and other AI crawlers never run JavaScript, so tracking scripts can't see them. They only show up in your server logs. LogBeam reads those requests from your server and shows who came, which pages they read and why.",
  visual: "crawler",
  logos: AI_CRAWLERS,
  points: [
    { icon: "bot", title: "22 AI crawlers", body: "From OpenAI, Anthropic, Perplexity, Google, Meta, Apple, Amazon, ByteDance, Common Crawl and more." },
    { icon: "tag", title: "Why they came", body: "Each crawler is marked as training, search indexing, or fetching a page for a user's question." },
    { icon: "file", title: "Which pages", body: "The pages each crawler reads most, and how that changes day by day." },
  ],
  sections: [
    {
      id: "how-it-works",
      icon: "server",
      title: "How AI crawler tracking works",
      blocks: [
        { kind: "p", text: "Your server, CDN or edge function sends LogBeam the requests it serves, with a secret crawler key. LogBeam keeps only the ones whose user agent belongs to a known AI crawler, drops the query string, and throws the rest away." },
        { kind: "code", label: "Send a request from your server", code: `curl -X POST https://crawl.logbeam.io/v1/crawlers \\\n  -H "Authorization: Bearer $LOGBEAM_CRAWLER_KEY" \\\n  -H "Content-Type: application/json" \\\n  -d '{"requests":[{\n    "url": "https://example.com/pricing",\n    "user_agent": "<the request's User-Agent header>",\n    "status": 200\n  }]}'` },
        { kind: "p", text: "Send up to 500 requests per call. A retried request is counted once." },
      ],
    },
    {
      id: "crawlers",
      icon: "bot",
      title: "The AI crawlers LogBeam knows",
      blocks: [
        {
          kind: "table",
          head: ["Company", "Crawlers"],
          rows: [
            ["OpenAI", "GPTBot, OAI-SearchBot, ChatGPT-User"],
            ["Anthropic", "ClaudeBot, Claude-SearchBot, Claude-User"],
            ["Perplexity", "PerplexityBot, Perplexity-User"],
            ["Meta", "Meta-ExternalAgent, Meta-ExternalFetcher, FacebookBot"],
            ["Google", "Google-CloudVertexBot"],
            ["Others", "Amazonbot, Applebot, Bytespider, CCBot, DuckAssistBot, MistralAI-User, AI2Bot, Diffbot, YouBot, cohere-ai"],
          ],
        },
      ],
    },
  ],
  faq: [
    { icon: "help", q: "Why can't Google Analytics see AI crawlers?", a: "Crawlers download your HTML without running JavaScript, so no tracking script loads. They only show up in your server's logs, which is where LogBeam reads them from." },
    { icon: "tag", q: "What is the difference between GPTBot and ChatGPT-User?", a: "GPTBot collects pages that may be used to train OpenAI's models. ChatGPT-User fetches a page because someone asked ChatGPT about it right now. LogBeam labels each crawler by its purpose." },
    { icon: "ban", q: "Should I block AI crawlers?", a: "It depends on whether you want AI assistants to know and cite your pages. Seeing which crawlers come and which pages they read is the first step before deciding in your robots.txt." },
    { icon: "server", q: "Where can I find AI crawler logs?", a: "In your web server's or CDN's access logs, by searching the user agent for names like GPTBot or ClaudeBot. LogBeam saves you the digging: send it the requests your server serves and it keeps only the AI crawler visits, grouped by crawler, page and day." },
  ],
  related: ["ai-search-analytics", "mcp-analytics", "cookieless-analytics"],
  links: [["Free AI crawler checker", "/tools/ai-crawler-checker"]],
};

const MCP: FeaturePage = {
  slug: "mcp-analytics",
  short: "Ask Claude",
  tagline: "Ask Claude about traffic.",
  badge: "claude",
  name: "Ask Claude",
  icon: "assistant",
  tone: "purple",
  keyword: "MCP analytics",
  metaTitle: "MCP analytics: ask Claude about your website traffic",
  description: "Connect Claude, Claude Code, Cursor or any MCP client to LogBeam and ask about your traffic, sources, funnels and revenue in plain words.",
  eyebrow: "MCP server",
  title: "MCP analytics: ask Claude about your traffic",
  lead: "LogBeam has an MCP server. Connect Claude, Claude Code, Cursor or any MCP client, and ask about your traffic, sources, funnels and revenue in plain words. No exports, no dashboards to learn.",
  visual: "ask-ai",
  logos: AI_CLIENTS,
  points: [
    { icon: "chart", title: "Your numbers, in words", body: "Traffic, top pages, sources, breakdowns, goals, funnels, custom events, revenue and AI traffic." },
    { icon: "key", title: "Read only, or more", body: "Tokens are read only by default. Give one write access and your assistant can add goals, funnels and notes." },
    { icon: "lock", title: "One click for Claude", body: "Add LogBeam as a connector in Claude and sign in. Claude Code and Cursor use a token." },
  ],
  sections: [
    {
      id: "connect",
      icon: "assistant",
      title: "Connect your AI assistant",
      blocks: [
        { kind: "p", text: "In Claude, add LogBeam as a custom connector with the server address `https://logbeam.io/api/mcp` and sign in. For Claude Code, Cursor and other clients, create a token on the AI access page and add it to the client's settings." },
        { kind: "code", label: "Claude Code", code: `claude mcp add --transport http logbeam https://logbeam.io/api/mcp \\\n  --header "Authorization: Bearer lb_at_…"` },
      ],
    },
    {
      id: "tools",
      icon: "settings",
      title: "What your assistant can do",
      blocks: [
        {
          kind: "table",
          head: ["Tool", "What it answers"],
          rows: [
            ["get_traffic_overview", "Visitors, page views, sessions, bounce rate and visit duration, with the change from the period before."],
            ["get_top_pages, get_traffic_sources", "The pages and sources that bring the most visits."],
            ["get_breakdown", "Any report by country, device, browser, campaign and more."],
            ["get_goals, get_funnels", "Conversions, drop-off and time to finish."],
            ["get_revenue", "Revenue by source, campaign or landing page."],
            ["get_ai_traffic", "Visits from AI assistants and AI crawler reads."],
            ["create_goal, create_funnel, add_note", "With a write token: set things up for you."],
          ],
        },
        { kind: "p", text: "Ask things like \"Which source brought the most paying customers last month?\" or \"Why did signups drop on Tuesday?\" and the assistant picks the tools it needs." },
      ],
    },
  ],
  faq: [
    { icon: "assistant", q: "What is an MCP server?", a: "MCP (Model Context Protocol) is an open standard that lets AI assistants use tools from other apps. LogBeam's MCP server gives Claude and other clients read access to your analytics, and write access if you allow it." },
    { icon: "people", q: "Which AI assistants work with LogBeam?", a: "Claude (web and desktop, as a connector), Claude Code, Cursor and any other client that speaks MCP over HTTP." },
    { icon: "lock", q: "Can the assistant change my data?", a: "Only with a write token, and then only to add goals, funnels and chart notes. It can never delete anything. Read-only tokens can only look." },
  ],
  related: ["ai-search-analytics", "funnel-analysis", "revenue-attribution"],
  links: [["Set up your AI agent", "/docs/agents"]],
};

export const FEATURES: readonly FeaturePage[] = [REVENUE, AI_SEARCH, CRAWLERS, MCP, FUNNELS, REALTIME, COOKIELESS];

export const FEATURES_HUB = {
  path: "/features",
  title: "LogBeam features",
  metaTitle: "Features: revenue, AI search, funnels and realtime",
  description: "Revenue attribution, AI search and AI crawler reports, an MCP server for Claude, funnels, real-time view and cookieless counting, on every plan.",
  lead: "Everything LogBeam does, one page each. Every feature is on every plan.",
} as const;

export const featurePath = (f: Pick<FeaturePage, "slug">) => `/features/${f.slug}`;

export function feature(slug: string): FeaturePage | undefined {
  return FEATURES.find((f) => f.slug === slug);
}
