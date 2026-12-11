import type { DocSection } from "@/lib/docs/guides";
import { questionsSection, toolCrumbs, toolJsonLd, toolMetadata, type ToolFaq, type ToolPageInfo } from "./tool-page";

type Env = Record<string, string | undefined>;

export const AB_TEST_PAGE = {
  path: "/tools/ab-test-calculator",
  title: "A/B test significance calculator",
  label: "A/B test calculator",
  metaTitle: "A/B Test Significance Calculator: free, with p-value · LogBeam",
  description: "Check whether version B really beat A. Enter visitors and conversions for each version to get the uplift, p-value and confidence range. Free, no sign-up.",
  lead: "Enter how many visitors saw each version and how many of them converted. You get the uplift, the p-value and a plain answer on whether the difference is real or could be chance.",
  blurb: "Check whether version B really beat A, with the uplift and p-value.",
  icon: "branch",
  appName: "LogBeam A/B test significance calculator",
  image: { title: "A/B test calculator", subtitle: "Real winner, or chance?" },
} as const satisfies ToolPageInfo;

export const AB_TEST_CRUMBS = toolCrumbs(AB_TEST_PAGE);

export const AB_TEST_FAQ: readonly ToolFaq[] = [
  {
    q: "What does statistically significant mean?",
    a: "It means a gap this big would be unlikely if both versions really converted at the same rate. At 95% confidence, \"unlikely\" means less than a 5% chance, which is a p-value under 0.05. It does not say how big or how valuable the difference is.",
  },
  {
    q: "What is a p-value?",
    a: "The chance of seeing a gap at least as big as yours if the two versions were truly the same. A p-value of 0.03 means that, with no real difference, results like yours would turn up about 3 times in 100 tests.",
  },
  {
    q: "Which test does this calculator use?",
    a: "A two-sided, two-proportion z-test with a pooled standard error, the standard test for comparing two conversion rates. The range for the difference uses the unpooled standard error.",
  },
  {
    q: "Can I stop my test as soon as it shows significant?",
    a: "No. Checking every day and stopping at the first significant result finds far more false winners than the confidence level promises. Decide the sample size before you start with the sample size calculator, and read the result once you reach it.",
  },
  {
    q: "Should I pick 90%, 95% or 99% confidence?",
    a: "95% is the usual choice. Use 99% when a wrong call is expensive, such as a pricing change, and 90% for cheap, easy-to-undo changes where speed matters more.",
  },
];

export const AB_TEST_SECTIONS: readonly DocSection[] = [
  {
    id: "how-it-works",
    icon: "branch",
    title: "How the test works",
    blocks: [
      {
        kind: "p",
        text: "Each version gets a [conversion rate](/tools/conversion-rate-calculator): conversions ÷ visitors. Rates always wobble by chance, so a higher rate for B is not enough on its own. The calculator asks how often a gap this big would show up if A and B were really the same. That chance is the **p-value**. When it is below 1 minus your confidence level (0.05 at 95%), the result is **significant**.",
      },
      { kind: "code", label: "The z-test", code: "pooled rate  p = (conversions A + conversions B) ÷ (visitors A + visitors B)\nstandard error  SE = √( p × (1 − p) × (1/visitors A + 1/visitors B) )\nz = (rate B − rate A) ÷ SE      p-value = 2 × (1 − Φ(|z|))" },
    ],
  },
  {
    id: "example",
    icon: "chart",
    title: "Two worked examples",
    blocks: [
      {
        kind: "table",
        head: ["", "Version A", "Version B", "Uplift", "p-value", "At 95%"],
        rows: [
          ["Test 1", "150 / 5,000 (3%)", "185 / 5,000 (3.7%)", "+23%", "0.052", "Not yet significant"],
          ["Test 2", "150 / 5,000 (3%)", "200 / 5,000 (4%)", "+33%", "0.007", "Significant"],
        ],
      },
      {
        kind: "p",
        text: "Test 1 looks like a 23% win, but a gap that size would turn up about 5 times in 100 even with no real difference, just over the line. Keep it running to the sample size you planned before calling it.",
      },
    ],
  },
  {
    id: "mistakes",
    icon: "ban",
    title: "Mistakes that fake a winner",
    blocks: [
      {
        kind: "list",
        items: [
          "**Stopping at the first green result.** Plan the visitors you need with the [sample size calculator](/tools/ab-test-sample-size-calculator) and read the result once, at the end.",
          "**Running for part of a week.** Weekday and weekend visitors behave differently. Run whole weeks.",
          "**Testing many versions or many goals at once.** Each extra comparison is another chance of a fluke. With 20 comparisons at 95%, one will likely look significant by luck.",
          "**Uneven splits you did not plan.** If a 50/50 test ends at 5,000 vs 4,300 visitors, something is broken in how versions are shown. Fix that before trusting the result.",
          "**Counting actions instead of people.** One visitor who clicks the button five times is one conversion.",
        ],
      },
    ],
  },
  {
    id: "in-logbeam",
    icon: "pulse",
    title: "Read each version's numbers in LogBeam",
    blocks: [
      {
        kind: "p",
        text: "LogBeam does not split your traffic; your testing or feature flag tool does that. Send which version a visitor saw as a property on a [custom event](/glossary/custom-events), then filter the dashboard by that property to read each version's visitors and goal completions:",
      },
      { kind: "code", label: "When the version is shown", code: `window.logbeam?.("track", "pricing_test_viewed", { variant: "b" });` },
      { kind: "p", text: "Put the two sets of numbers into the calculator above. [Install LogBeam](/docs) in one line. In its default private mode it sets no cookies." },
    ],
  },
  questionsSection(AB_TEST_FAQ),
];

export function abTestMetadata() {
  return toolMetadata(AB_TEST_PAGE);
}

export function abTestJsonLd(env: Env): Record<string, unknown> {
  return toolJsonLd(AB_TEST_PAGE, AB_TEST_FAQ, env);
}
