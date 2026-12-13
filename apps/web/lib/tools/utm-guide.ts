import type { DocSection } from "@/lib/docs/guides";
import { questionsSection, toolCrumbs, toolJsonLd, toolMetadata, type ToolFaq, type ToolPageInfo } from "./tool-page";
import { UTM_FIELD_INFO, UTM_FIELDS } from "./utm";

type Env = Record<string, string | undefined>;

export const UTM_PAGE = {
  path: "/tools/utm-builder",
  title: "Free UTM builder",
  label: "UTM builder",
  metaTitle: "Free UTM Builder: campaign links for Google and Facebook ads · LogBeam",
  description: "Build UTM links for Google Ads, Facebook ads, Instagram, LinkedIn and newsletters, with Meta's dynamic URL parameters. Free, no sign-up, runs in your browser.",
  lead: "Add UTM tags to any link in a few seconds. Pick where you'll post it, name the campaign and copy the link. It runs in your browser: nothing you type is sent anywhere.",
  blurb: "Add UTM tags to any link and copy a clean campaign link in seconds.",
  icon: "link",
  appName: "LogBeam UTM builder",
  image: { title: "UTM builder", subtitle: "Campaign links in seconds." },
} as const satisfies ToolPageInfo;

export const UTM_CRUMBS = toolCrumbs(UTM_PAGE);

export const UTM_FAQ: readonly ToolFaq[] = [
  {
    q: "Which UTM tags do I need?",
    a: "Source, medium and campaign. Every campaign report groups by those three. Term and content are optional: term is for paid search keywords, content tells two links in the same campaign apart.",
  },
  {
    q: "Are UTM tags case sensitive?",
    a: "Yes. Most analytics tools count \"Facebook\" and \"facebook\" as two sources. This builder lower-cases every value and turns spaces into hyphens, so the same campaign always lands in one row.",
  },
  {
    q: "Do UTM tags hurt SEO?",
    a: "No. Search engines don't rank a page higher or lower for its UTM tags. Keep them off links between your own pages, though, because a tagged internal link makes a normal visit look like a campaign.",
  },
  {
    q: "Can I use UTM links in emails and QR codes?",
    a: "Yes. A UTM link is an ordinary web address, so it works anywhere a link does: emails, QR codes, PDFs, bios and ads.",
  },
  {
    q: "What UTM parameters should I use for Facebook ads?",
    a: "utm_source=facebook, utm_medium=paid_social and a campaign name. Pick \"Facebook ads\" above to fill in the first two. In Ads Manager you can also use Meta's dynamic parameters, such as {{campaign.name}} and {{ad.name}}, so every ad is tagged with its own name.",
  },
  {
    q: "Does this tool save my links?",
    a: "No. The link is built in your browser and nothing you type leaves the page.",
  },
];

const fieldRows = UTM_FIELDS.map((f) => [f, UTM_FIELD_INFO[f].hint, UTM_FIELD_INFO[f].example]);

export const UTM_SECTIONS: readonly DocSection[] = [
  {
    id: "what-are-utm-tags",
    icon: "tag",
    title: "What UTM tags are",
    blocks: [
      {
        kind: "p",
        text: "UTM tags are short labels added to the end of a link, after a `?`. When someone clicks the link, your analytics reads the labels and files the visit under that source, medium and campaign, instead of a vague \"direct\" or \"social\".",
      },
      { kind: "table", head: ["Tag", "What it says", "Example"], rows: fieldRows },
      { kind: "code", label: "A tagged link", code: "https://example.com/pricing?utm_source=newsletter&utm_medium=email&utm_campaign=spring-launch" },
    ],
  },
  {
    id: "naming",
    icon: "check",
    title: "Name them so reports stay clean",
    blocks: [
      {
        kind: "list",
        items: [
          "**Always lower case.** \"Facebook\" and \"facebook\" become two rows in most reports.",
          "**Hyphens, not spaces.** A space turns into `%20` and is easy to mistype later.",
          "**One name per place.** Pick `x` or `twitter` and use it every time.",
          "**Medium is the kind of link**, such as `cpc`, `social`, `email` or `referral`. The place goes in source.",
          "**Never tag links between your own pages.** It makes an ordinary visit look like it came from a campaign.",
        ],
      },
    ],
  },
  {
    id: "facebook-ads",
    icon: "link",
    title: "UTM parameters for Facebook and Instagram ads",
    blocks: [
      {
        kind: "p",
        text: "For paid Meta ads, use `utm_source=facebook` (or `instagram`) and `utm_medium=paid_social`, so the visits are kept apart from your free posts. The **Facebook ads** button above fills both in.",
      },
      {
        kind: "p",
        text: "Instead of typing a campaign name for every ad, put the tags in the ad's URL parameters field in Ads Manager and use Meta's dynamic parameters. Meta replaces each one with the real value when the ad runs:",
      },
      {
        kind: "table",
        head: ["Dynamic parameter", "Replaced with"],
        rows: [
          ["{{campaign.name}}", "The campaign's name"],
          ["{{adset.name}}", "The ad set's name"],
          ["{{ad.name}}", "The ad's name"],
          ["{{campaign.id}}, {{adset.id}}, {{ad.id}}", "Their IDs, which never change"],
        ],
      },
      { kind: "code", label: "URL parameters for a Meta ad", code: "utm_source=facebook&utm_medium=paid_social&utm_campaign={{campaign.name}}&utm_content={{ad.name}}" },
      {
        kind: "p",
        text: "Meta keeps the names as they were when the ad was first published, so renaming a campaign later does not change its tag. Use the IDs if you rename often.",
      },
    ],
  },
  {
    id: "see-results",
    icon: "chart",
    title: "See every campaign in LogBeam",
    blocks: [
      {
        kind: "p",
        text: "LogBeam keeps the UTM tags of every visit, without cookies. The Sources panel on your dashboard has **UTM source**, **Medium** and **Campaign** tabs, and you can filter the whole dashboard to one campaign. Connect Stripe, Dodo Payments or Polar and you also see the [revenue each campaign brought in](/features/revenue-attribution).",
      },
      { kind: "p", text: "[Install LogBeam](/docs) in one line, or [compare it with Google Analytics](/compare/google-analytics)." },
    ],
  },
  questionsSection(UTM_FAQ),
];

export function utmMetadata() {
  return toolMetadata(UTM_PAGE);
}

/** Breadcrumbs, the tool as a free WebApplication, and its questions as an FAQPage. */
export function utmJsonLd(env: Env): Record<string, unknown> {
  return toolJsonLd(UTM_PAGE, UTM_FAQ, env);
}
