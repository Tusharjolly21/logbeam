import type { DocSection } from "@/lib/docs/guides";
import { questionsSection, toolCrumbs, toolJsonLd, toolMetadata, type ToolFaq, type ToolPageInfo } from "./tool-page";

type Env = Record<string, string | undefined>;

export const CONVERSION_RATE_PAGE = {
  path: "/tools/conversion-rate-calculator",
  title: "Conversion rate calculator",
  label: "Conversion rate calculator",
  metaTitle: "Conversion Rate Calculator: free, with a confidence range · LogBeam",
  description: "Work out your conversion rate from visitors and sign-ups or sales, see the range the true rate sits in, and how many more you need to hit a target. Free.",
  lead: "Type your visitors and how many of them signed up, bought or booked. You get the rate, the range it is probably in, and how far you are from a target. It all runs in your browser.",
  blurb: "Work out a conversion rate and the range the true rate probably sits in.",
  icon: "target",
  appName: "LogBeam conversion rate calculator",
  image: { title: "Conversion rate calculator", subtitle: "Your rate, and how sure you can be." },
} as const satisfies ToolPageInfo;

export const CONVERSION_RATE_CRUMBS = toolCrumbs(CONVERSION_RATE_PAGE);

export const CONVERSION_RATE_FAQ: readonly ToolFaq[] = [
  {
    q: "How do I calculate conversion rate?",
    a: "Divide the number of visitors who completed the action by the number of visitors, then multiply by 100. 120 sign-ups from 4,000 visitors is 120 ÷ 4,000 × 100 = 3%.",
  },
  {
    q: "Should I divide by visitors, sessions or page views?",
    a: "Visitors, unless you have a reason not to. One person who visits three times and buys once is one buyer out of one person. Dividing by sessions or page views makes the same result look smaller, and changes whenever people browse more.",
  },
  {
    q: "What is a good conversion rate?",
    a: "It depends on what counts as a conversion, the price, and where the traffic comes from, so averages from other sites rarely tell you much. A free newsletter sign-up and a $500 purchase live on different scales. Compare your rate with your own last month, and per source, instead.",
  },
  {
    q: "What does the range under the rate mean?",
    a: "It is the 95% Wilson score interval: the band the true rate very likely sits in, given how many visitors you have. With few visitors the band is wide, so a jump from 2% to 3% can be noise. As visitors grow, the band narrows.",
  },
  {
    q: "Does this calculator store my numbers?",
    a: "No. The maths runs in your browser and nothing you type leaves the page.",
  },
];

export const CONVERSION_RATE_SECTIONS: readonly DocSection[] = [
  {
    id: "formula",
    icon: "target",
    title: "How to work it out",
    blocks: [
      { kind: "code", label: "The formula", code: "conversion rate = visitors who completed the action ÷ all visitors × 100" },
      {
        kind: "p",
        text: "A pricing page gets **4,000 visitors** in a month and **120** of them start a trial. The trial conversion rate is 120 ÷ 4,000 × 100 = **3%**. Count people, not actions: someone who signs up twice is still one person who signed up.",
      },
      {
        kind: "table",
        head: ["Visitors", "Completed", "Rate"],
        rows: [
          ["4,000", "120", "3%"],
          ["850", "17", "2%"],
          ["25,000", "1,125", "4.5%"],
        ],
      },
    ],
  },
  {
    id: "range",
    icon: "chart",
    title: "Why the calculator shows a range",
    blocks: [
      {
        kind: "p",
        text: "A rate measured on a few hundred visitors moves a lot by chance. The calculator puts a **95% Wilson score interval** around it: the band the real rate very likely sits in. Wilson's method stays between 0% and 100% and behaves with small numbers, where the textbook \"rate ± 1.96 standard errors\" can drop below zero.",
      },
      {
        kind: "list",
        items: [
          "**17 out of 850** is 2%, with a range of about 1.3% to 3.2%. Another month at 2.8% is inside that band, so it may not be a real change.",
          "**1,125 out of 25,000** is 4.5%, with a range of about 4.2% to 4.8%. Here a move to 5% would stand out.",
        ],
      },
      { kind: "p", text: "To compare two versions of a page properly, use the [A/B test calculator](/tools/ab-test-calculator)." },
    ],
  },
  {
    id: "count-it-right",
    icon: "check",
    title: "Count it the same way every time",
    blocks: [
      {
        kind: "list",
        items: [
          "**Same people, same period.** Divide this month's sign-ups by this month's visitors, never last month's.",
          "**Visitors, not page views.** Page views grow when people browse more, which makes the rate drop for no reason.",
          "**One action per rate.** \"Signed up\" and \"bought\" are two rates. Mixed together, they hide which one moved.",
          "**Leave out bots and your own team.** Both add visitors who never buy.",
          "**Split by source.** A rate for all traffic mixes a 6% newsletter with a 0.5% social post. Per-source rates show where to spend.",
        ],
      },
    ],
  },
  {
    id: "in-logbeam",
    icon: "pulse",
    title: "Track it in LogBeam",
    blocks: [
      {
        kind: "p",
        text: "In LogBeam each **goal** (a page or a [custom event](/glossary/custom-events)) shows the visitors who reached it and its rate out of all visitors, for any period, source or campaign. **Purchase rate** on the Revenue page counts paying customers from Stripe, Dodo Payments or Polar, so a sale is counted once even if the thank-you page never loads.",
      },
      {
        kind: "p",
        text: "Read more about [conversion rate](/glossary/conversion-rate), see where people drop out with [funnels](/features/funnel-analysis), or [install LogBeam](/docs) in one line.",
      },
    ],
  },
  questionsSection(CONVERSION_RATE_FAQ),
];

export function conversionRateMetadata() {
  return toolMetadata(CONVERSION_RATE_PAGE);
}

export function conversionRateJsonLd(env: Env): Record<string, unknown> {
  return toolJsonLd(CONVERSION_RATE_PAGE, CONVERSION_RATE_FAQ, env);
}
