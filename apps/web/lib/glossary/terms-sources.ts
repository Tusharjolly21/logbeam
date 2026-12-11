import { list, p, type GlossaryTerm } from "./types";

/** Where visits come from. Rules from lib/stats (source.ts, channels.ts) and @logbeam/shared (referrers.ts, privacy.ts). */
export const SOURCE_TERMS: readonly GlossaryTerm[] = [
  {
    slug: "referrer",
    term: "Referrer",
    category: "sources",
    icon: "link",
    question: "What is a referrer?",
    description: "A referrer is the page or site a visitor came from, sent by the browser with each request. What it shows, when it is missing, and how LogBeam names sources.",
    definition: "A referrer is the address of the page a visitor was on when they clicked through to your site. Browsers send it with the request, and analytics tools turn it into a traffic source.",
    sections: [
      {
        id: "what-it-carries",
        icon: "help",
        title: "What it carries, and what it does not",
        blocks: [
          p("Most browsers send only the other site's origin, such as `https://www.google.com/`, not the full address: you learn that a visitor came from Google, not what they searched for."),
          p("Some arrivals send no referrer at all: links in apps and many email programs, bookmarks, typed addresses, and pages that ask browsers not to send one. Those visits are counted as [direct traffic](/glossary/direct-traffic). [UTM parameters](/glossary/utm-parameters) fill that gap for links you share yourself."),
        ],
      },
      {
        id: "in-logbeam",
        icon: "chart",
        title: "How LogBeam names sources",
        blocks: [
          list(
            "Each referrer is reduced to one canonical name, so `www.google.com`, `google.co.in` and the Google app all show as **google.com**.",
            "Links from apps (`android-app://com.linkedin.android`) are named after the product's website.",
            "A link from your own site is not a source: those page views keep the visit's original source.",
            "Coming back from a payment checkout (Stripe, Dodo Payments and others) is never a source, so the checkout does not take credit for the sale.",
            "Known sources show their real logo in every report.",
          ),
        ],
      },
    ],
    related: ["direct-traffic", "utm-parameters", "traffic-channels"],
  },
  {
    slug: "direct-traffic",
    term: "Direct traffic",
    category: "sources",
    icon: "enter",
    question: "What is direct traffic?",
    description: "Direct traffic is visits that arrive with no referrer and no campaign tags. What really sits in it, why it grows, and how to shrink it with UTM tags.",
    definition: "Direct traffic is visits that arrive with no referrer and no campaign tags, so the tool cannot tell where they came from.",
    sections: [
      {
        id: "whats-in-it",
        icon: "help",
        title: "What is really in it",
        blocks: [
          p("Some direct visits really are people typing your address or using a bookmark. Many are not: links opened from chat apps, email programs, PDFs and mobile apps often arrive without a referrer. This hidden share is sometimes called dark social."),
        ],
      },
      {
        id: "shrink-it",
        icon: "target",
        title: "How to shrink it",
        blocks: [
          p("Tag every link you share yourself with [UTM parameters](/glossary/utm-parameters): newsletters, social posts, ads and links in your product. A tagged visit is reported under its campaign even when the browser sends no referrer. The [free UTM builder](/tools/utm-builder) makes the links."),
        ],
      },
      {
        id: "in-logbeam",
        icon: "chart",
        title: "How LogBeam counts it",
        blocks: [
          p("A visit is **Direct** when it has no referrer from another site and no `utm_source` or `utm_medium`. Links from your own pages and returns from a payment checkout do not make a visit direct: the visit keeps the source it arrived with."),
        ],
      },
    ],
    related: ["referrer", "utm-parameters", "traffic-channels"],
  },
  {
    slug: "utm-parameters",
    term: "UTM parameters",
    category: "sources",
    icon: "tag",
    question: "What are UTM parameters?",
    description: "UTM parameters are tags added to a link (utm_source, utm_medium, utm_campaign) so analytics can tell which campaign sent a visit. The five tags and examples.",
    definition: "UTM parameters are tags added to the end of a link, such as `?utm_source=newsletter&utm_medium=email`, that tell analytics which campaign sent the visit.",
    sections: [
      {
        id: "the-five",
        icon: "tag",
        title: "The five tags",
        blocks: [
          {
            kind: "table",
            head: ["Tag", "What it names"],
            rows: [
              ["utm_source", "Where the link was placed: newsletter, google, linkedin."],
              ["utm_medium", "The kind of placement: email, cpc, social."],
              ["utm_campaign", "The campaign: spring_sale, launch_week."],
              ["utm_term", "The paid keyword, for search ads."],
              ["utm_content", "Which link or ad, when one campaign has several."],
            ],
          },
          p("Use lowercase and the same spelling every time: `Email` and `email` count as different values in most tools."),
        ],
      },
      {
        id: "in-logbeam",
        icon: "chart",
        title: "How LogBeam uses them",
        blocks: [
          p("LogBeam keeps the five UTM tags from the address of each page view and drops every other query parameter before storing it. The Sources card shows UTM sources, mediums and campaigns, and they decide the visit's [channel](/glossary/traffic-channels): `utm_medium=cpc` from Google is Paid search, `utm_medium=email` is Email."),
          p("With [revenue attribution](/glossary/first-touch-attribution), the Revenue page ranks campaigns by the money they brought in, not only by clicks."),
          p("Make tagged links with the [free UTM builder](/tools/utm-builder)."),
        ],
      },
    ],
    related: ["traffic-channels", "referrer", "first-touch-attribution"],
  },
  {
    slug: "traffic-channels",
    term: "Traffic channels",
    category: "sources",
    icon: "layers",
    question: "What are traffic channels?",
    description: "Traffic channels group every source into a few buckets such as Organic search, Social, Email and Paid search. How visits are sorted and the rules LogBeam uses.",
    definition: "Traffic channels group every source of visits into a handful of buckets, such as Organic search, Social, Email, Referral and Direct, so you can see the shape of your traffic at a glance.",
    sections: [
      {
        id: "how-sorted",
        icon: "filter",
        title: "How a visit is sorted",
        blocks: [
          p("A channel comes from two things every visit already has: the [referrer](/glossary/referrer) and the [UTM tags](/glossary/utm-parameters). A visit from google.com with no tags is Organic search; the same visit tagged `utm_medium=cpc` is Paid search."),
        ],
      },
      {
        id: "in-logbeam",
        icon: "chart",
        title: "LogBeam's channels",
        blocks: [
          p("LogBeam's rules loosely follow Google Analytics' default channel grouping, so numbers read the same if you are moving over. The rules are checked in this order:"),
          list(
            "**Paid search**, **Paid social** and **Other ads**: a paid `utm_medium` such as cpc, ppc or paid, or a display medium.",
            "**Email**: an email medium, or a mail app or newsletter tool as the source.",
            "**Affiliates**: `utm_medium=affiliate`.",
            "**AI assistants**: ChatGPT, Perplexity, Claude, Gemini, Copilot and other assistants. See [AI referral traffic](/glossary/ai-referral-traffic).",
            "**Organic search**, **Video** and **Social**: a search engine, a video site or a social network.",
            "**Referral**: any other site.",
            "**Other campaigns**: UTM tags that match none of the above.",
            "**Direct**: no referrer and no tags.",
          ),
        ],
      },
    ],
    related: ["utm-parameters", "referrer", "ai-referral-traffic"],
  },
];
