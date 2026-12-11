import type { DocSection } from "@/lib/docs/guides";
import { questionsSection, toolCrumbs, toolJsonLd, toolMetadata, type ToolFaq, type ToolPageInfo } from "./tool-page";

type Env = Record<string, string | undefined>;

export const SAMPLE_SIZE_PAGE = {
  path: "/tools/ab-test-sample-size-calculator",
  title: "A/B test sample size calculator",
  label: "Sample size calculator",
  metaTitle: "A/B Test Sample Size Calculator: visitors and days needed · LogBeam",
  description: "Find how many visitors each version of an A/B test needs, and how many days that takes at your traffic. Set baseline rate, effect, confidence and power. Free.",
  lead: "Before you start a test, find out how many visitors it needs to spot the change you hope for, and how long that takes at your traffic. Then you know when to read the result.",
  blurb: "Find how many visitors and days an A/B test needs before you start it.",
  icon: "people",
  appName: "LogBeam A/B test sample size calculator",
  image: { title: "Sample size calculator", subtitle: "How many visitors your test needs." },
} as const satisfies ToolPageInfo;

export const SAMPLE_SIZE_CRUMBS = toolCrumbs(SAMPLE_SIZE_PAGE);

export const SAMPLE_SIZE_FAQ: readonly ToolFaq[] = [
  {
    q: "What is the minimum detectable effect?",
    a: "The smallest change you want the test to be able to find, relative to your current rate. 20% on a 5% rate means you want to detect a move to 6%. Smaller effects need many more visitors: halving the effect roughly quadruples the sample.",
  },
  {
    q: "What does statistical power mean?",
    a: "The chance the test finds a real effect of the size you set. At 80% power, if B truly is 20% better, the test will show it as significant 8 times out of 10. The other 2 times it will miss it.",
  },
  {
    q: "Which formula does this calculator use?",
    a: "The standard sample size formula for a two-sided test of two proportions, without continuity correction. It gives the visitors each version needs; the total multiplies that by the number of versions.",
  },
  {
    q: "What if my site does not have enough traffic?",
    a: "Test bigger changes, which need fewer visitors; test on your busiest pages; or measure a step closer to the change, such as clicks on the new button instead of purchases a week later.",
  },
  {
    q: "Does this calculator store my numbers?",
    a: "No. The maths runs in your browser and nothing you type leaves the page.",
  },
];

export const SAMPLE_SIZE_SECTIONS: readonly DocSection[] = [
  {
    id: "inputs",
    icon: "settings",
    title: "What each input means",
    blocks: [
      {
        kind: "table",
        head: ["Input", "What it is", "Typical"],
        rows: [
          ["Current conversion rate", "How often visitors convert today, on the page you are testing", "From your analytics"],
          ["Minimum effect", "The smallest lift worth finding, relative to the current rate", "10% to 30%"],
          ["Confidence", "How sure you want to be that a winner is not chance", "95%"],
          ["Power", "How likely the test is to catch a real effect of that size", "80%"],
          ["Daily visitors", "Visitors who reach the test each day, across all versions", "From your analytics"],
        ],
      },
    ],
  },
  {
    id: "example",
    icon: "chart",
    title: "A worked example",
    blocks: [
      {
        kind: "p",
        text: "A sign-up page converts at **5%**. You want to catch a **20%** lift, to 6%, at 95% confidence and 80% power. Each version needs **8,158 visitors**, so an A/B test needs 16,316 in total. With 1,000 visitors a day, that is **17 days**; run it to 21 for three whole weeks.",
      },
      {
        kind: "table",
        head: ["Current rate", "Lift to find", "Visitors per version"],
        rows: [
          ["5%", "20%", "8,158"],
          ["5%", "10%", "31,234"],
          ["3%", "10%", "53,211"],
          ["2%", "15%", "36,693"],
        ],
      },
      { kind: "p", text: "Small lifts on low rates take a lot of traffic. That is why most teams test bold changes first." },
    ],
  },
  {
    id: "how-long",
    icon: "calendar",
    title: "How long to run the test",
    blocks: [
      {
        kind: "list",
        items: [
          "**Until each version has its visitors.** Reading the result earlier, and stopping when it looks good, finds winners that are not real.",
          "**In whole weeks.** Monday visitors and Saturday visitors behave differently. Round the days up to a multiple of 7.",
          "**Not across a big change.** A sale, a launch or a holiday in the middle of a test mixes two kinds of visitors.",
        ],
      },
      { kind: "p", text: "When it is done, put each version's numbers into the [A/B test calculator](/tools/ab-test-calculator)." },
    ],
  },
  {
    id: "in-logbeam",
    icon: "pulse",
    title: "Find your numbers in LogBeam",
    blocks: [
      {
        kind: "p",
        text: "Your current rate is the **rate** next to a goal in LogBeam: visitors who reached it out of all visitors. Filter by the page you plan to test to get its daily visitors. Read how LogBeam counts [unique visitors](/glossary/unique-visitors) and [conversion rate](/glossary/conversion-rate), or [install it](/docs) in one line.",
      },
    ],
  },
  questionsSection(SAMPLE_SIZE_FAQ),
];

export function sampleSizeMetadata() {
  return toolMetadata(SAMPLE_SIZE_PAGE);
}

export function sampleSizeJsonLd(env: Env): Record<string, unknown> {
  return toolJsonLd(SAMPLE_SIZE_PAGE, SAMPLE_SIZE_FAQ, env);
}
