import { PROVIDER_GUIDES } from "@/app/dashboard/[siteId]/settings/payment-providers";
import { SOURCE_GUIDES } from "@/app/dashboard/[siteId]/settings/import/guides";
import type { IconName } from "@/lib/marketing/content";
import type { DocBlock, DocSection } from "./guides";

/**
 * /docs/<topic>: setup docs for what goes beyond the tag. The provider steps and import steps are the same
 * objects the site settings pages show (PROVIDER_GUIDES, SOURCE_GUIDES), so the two never disagree; the API
 * rules come from packages/shared (server-events.ts, revenue.ts) and apps/collector.
 */

// Local, not imported from ./guides: the sitemap list imports this file, and guides.ts sits in that import cycle.
const p = (text: string): DocBlock => ({ kind: "p", text });
const list = (...items: string[]): DocBlock => ({ kind: "list", items });
const code = (label: string, text: string): DocBlock => ({ kind: "code", label, code: text });

/** The collector's public origin (collectorUrl() on logbeam.io). */
export const COLLECTOR = "https://collect.logbeam.io";

export interface TopicPage {
  /** /docs/<slug>. */
  slug: string;
  /** Short name for the breadcrumb and link lists. */
  name: string;
  icon: IconName;
  /** Page heading and title tag, without " · LogBeam". */
  title: string;
  /** Meta description, at most 160 characters. */
  description: string;
  lead: string;
  sections: readonly DocSection[];
  /** How many of the first sections are numbered steps. */
  numbered: number;
}

const providerSections = (Object.keys(PROVIDER_GUIDES) as (keyof typeof PROVIDER_GUIDES)[]).map((id): DocSection => {
  const g = PROVIDER_GUIDES[id];
  return {
    id: `provider-${id}`,
    icon: "card",
    title: g.name,
    blocks: [
      p(`Reads: ${g.blurb.toLowerCase()}. Send the endpoint these events: ${g.events.map((e) => `\`${e}\``).join(", ")}. The signing secret is in ${g.secretFrom}.`),
      p(g.visitorNote),
      code(`${g.name} checkout`, g.checkout),
    ],
  };
});

const REVENUE: TopicPage = {
  slug: "revenue",
  name: "Revenue",
  icon: "coin",
  title: "Track revenue from Stripe, Polar and Dodo Payments",
  description: "Connect Stripe, Polar or Dodo Payments to LogBeam with a signed webhook, tie each sale to the visit that brought the buyer, and see revenue by source.",
  lead: "Connect your payment provider once. Every sale and refund then arrives by itself, tied to the visit that brought the buyer, so revenue shows by source, campaign and landing page.",
  numbered: 3,
  sections: [
    {
      id: "product-mode",
      icon: "person",
      title: "Switch the site to Product mode",
      blocks: [
        p("Revenue needs Product mode, which keeps an anonymous id in the browser so a visit last week and a payment today belong to the same visitor. Change **Tracking mode** in the site's **Settings**, **General**, and add `data-mode=\"product\"` to your tag."),
      ],
    },
    {
      id: "connect",
      icon: "link",
      title: "Connect your payment provider",
      blocks: [
        p("Open the site's **Settings**, then **Revenue**, and click **Connect** next to your provider. LogBeam shows an endpoint address for it."),
        list(
          "Add that endpoint as a webhook in your provider's dashboard, with the events listed for it below.",
          "Copy the endpoint's signing secret from your provider and paste it into LogBeam. The provider shows **Connected** once it is saved.",
        ),
        p("LogBeam checks the signature on every webhook, so it only counts payments your provider really sent. A webhook sent twice is counted once."),
      ],
    },
    {
      id: "visitor-id",
      icon: "route",
      title: "Put the visitor id on the checkout",
      blocks: [
        p("To tie a payment to its visit, read the visitor's id in the browser with `logbeam(\"visitorId\")`, send it with the buy request to your server, and put it in the checkout's metadata as `logbeam_visitor_id`. The code for each provider is below."),
        p("Or let your coding agent do it: the Revenue settings page has a prompt that adds the id to your checkout. Payments without an id still count toward revenue, just without a source."),
      ],
    },
    ...providerSections,
    {
      id: "how-credited",
      icon: "chart",
      title: "How a sale is credited",
      blocks: [
        p("LogBeam credits each payment to the visitor's **first visit in the 30 days before it**: its source, campaign and landing page. A refund is taken off the same channel as the sale, so the numbers are net."),
        p("Using another provider, or your own billing? Record sales from your server with the [server API](/docs/server-api)."),
      ],
    },
  ],
};

const SERVER_API: TopicPage = {
  slug: "server-api",
  name: "Server API",
  icon: "server",
  title: "Send events and sales from your server",
  description: "Send custom events and purchases to LogBeam from your backend with the site's server key: request format, limits, retries and error codes.",
  lead: "Some things happen where the browser can't see them: a renewal, an export that finished, a sale through your own billing. Send them from your server with the site's server key.",
  numbered: 0,
  sections: [
    {
      id: "server-key",
      icon: "key",
      title: "The server key",
      blocks: [
        p("Open the site's **Settings**, then **Revenue**, and find **Server key** under **For developers**. Owners, admins and members manage it. Keep it on your server: the API sends no CORS headers, so browsers can't use it."),
        p("Both endpoints need the site in **Product mode**, the only mode where the browser's anonymous id stays the same long enough to tie server data to visits. Read it in the browser with `logbeam(\"visitorId\")` and pass it to your server."),
      ],
    },
    {
      id: "events",
      icon: "tag",
      title: "Send custom events",
      blocks: [
        code(
          "POST /v1/server-events",
          `curl -X POST ${COLLECTOR}/v1/server-events \\\n  -H "Authorization: Bearer $LOGBEAM_SERVER_KEY" \\\n  -H "Content-Type: application/json" \\\n  -d '{"events":[{\n    "name": "subscription_renewed",\n    "anonymous_id": "<logbeam(\\"visitorId\\") from the browser>",\n    "event_id": "sub_123:2026-12",\n    "props": { "plan": "pro" }\n  }]}'`,
        ),
        {
          kind: "table",
          head: ["Field", "Rules"],
          rows: [
            ["name", "Required. Starts with a letter; then letters, digits, `.`, `_`, `:` or `-`."],
            ["anonymous_id or user_id", "At least one, so the event belongs to someone. Up to 128 characters."],
            ["event_id", "Optional. Your own id for this occurrence: sending it again is a retry and is stored once."],
            ["occurred_at", "Optional ISO 8601 time, up to 7 days back. Defaults to when the request arrives."],
            ["url", "Optional http(s) address. Only its host and path are kept."],
            ["props", "Optional object of details, same rules as browser events."],
          ],
        },
        p("Up to 100 events per request. Server events count toward your plan like browser events."),
      ],
    },
    {
      id: "sales",
      icon: "coin",
      title: "Record sales and refunds",
      blocks: [
        code(
          "POST /v1/revenue",
          `curl -X POST ${COLLECTOR}/v1/revenue \\\n  -H "Authorization: Bearer $LOGBEAM_SERVER_KEY" \\\n  -H "Content-Type: application/json" \\\n  -d '{"events":[{\n    "type": "purchase",\n    "order_id": "order_1042",\n    "amount_cents": 4900,\n    "currency": "USD",\n    "anonymous_id": "<logbeam(\\"visitorId\\") from the browser>"\n  }]}'`,
        ),
        {
          kind: "table",
          head: ["Field", "Rules"],
          rows: [
            ["type", "Required: `purchase` or `refund`."],
            ["order_id", "Required. With `type` and `refund_id` it makes the payment unique, so a retry never counts twice."],
            ["refund_id", "Optional. Tells several refunds of one order apart."],
            ["amount_cents", "Required whole number of cents (minor units), 0 or more; a refund needs more than 0."],
            ["currency", "Required 3-letter ISO code, such as `USD` or `EUR`."],
            ["anonymous_id, user_id", "Optional. The visitor id ties the sale to the visits before it."],
            ["occurred_at", "Optional ISO 8601 time, up to 90 days back."],
          ],
        },
        p("Up to 100 payments per request. Stripe, Polar and Dodo Payments don't need this: [connect them with a webhook](/docs/revenue)."),
      ],
    },
    {
      id: "responses",
      icon: "check",
      title: "Responses",
      blocks: [
        {
          kind: "table",
          head: ["Status", "Means"],
          rows: [
            ["202", "Accepted: `{\"accepted\": <count>}`."],
            ["400", "The body breaks a rule (`invalid_batch`, with the event and the reason), or the site is not in Product mode."],
            ["401", "The server key is missing or wrong."],
            ["402", "The plan's event limit is reached."],
            ["413", "The body is over 256 KB."],
            ["429 and 503", "Too many requests, or a short outage. Wait for `Retry-After` and send the same body again."],
          ],
        },
      ],
    },
  ],
};

const importSections = (Object.keys(SOURCE_GUIDES) as (keyof typeof SOURCE_GUIDES)[]).map((id): DocSection => {
  const g = SOURCE_GUIDES[id];
  return {
    id: `from-${id}`,
    icon: "inbox",
    title: `From ${g.name}`,
    blocks: [{ kind: "list", items: g.steps }, ...(g.code ? [code(g.code.label, g.code.text)] : []), p(g.note)],
  };
});

const IMPORTS: TopicPage = {
  slug: "imports",
  name: "Imports",
  icon: "inbox",
  title: "Import your history from Umami, PostHog or Plausible",
  description: "Move to LogBeam without losing your history: import visits and events from Umami or PostHog, or daily totals from Plausible. Days you already have are skipped.",
  lead: "Bring your old numbers with you. Export from Umami, PostHog or Plausible, upload the file in your site's settings, and the imported days show up in your reports.",
  numbered: 0,
  sections: [
    {
      id: "where",
      icon: "settings",
      title: "Where to import",
      blocks: [
        p("Open the site's **Settings**, then **Import data**, pick the tool and upload its export. Imported visits show up in every report, like the ones LogBeam collects."),
        list("Days LogBeam already has are left out, so nothing counts twice.", "Each import can be removed again from the same page.", "Viewers can't import; owners, admins and members can."),
      ],
    },
    ...importSections,
    {
      id: "others",
      icon: "help",
      title: "Coming from another tool",
      blocks: [p("Google Analytics, Fathom and others can't be imported yet. Run LogBeam next to your old tool for a few weeks before you switch, and keep the old reports for the time before. See [how LogBeam compares](/compare).")],
    },
  ],
};

export const TOPICS: readonly TopicPage[] = [REVENUE, SERVER_API, IMPORTS];

export const topicPath = (t: Pick<TopicPage, "slug">) => `/docs/${t.slug}`;

export function topic(slug: string): TopicPage | undefined {
  return TOPICS.find((t) => t.slug === slug);
}
