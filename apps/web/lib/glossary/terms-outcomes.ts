import { list, p, type GlossaryTerm } from "./types";

/**
 * What visits lead to: events, goals, funnels, revenue and coming back. Rules from lib/goals, lib/funnels,
 * lib/revenue (kpis.ts: first touch, 30-day look-back) and lib/stats/returning.ts. In LogBeam's own words only a
 * real purchase is a "conversion"; goals are "reached" or "completed".
 */
export const OUTCOME_TERMS: readonly GlossaryTerm[] = [
  {
    slug: "custom-events",
    term: "Custom events",
    category: "outcomes",
    icon: "tag",
    question: "What are custom events in analytics?",
    description: "Custom events record actions that are not page views, such as a signup, a download or a button click. When to send them, naming tips, and an example.",
    definition: "A custom event records something a visitor did that is not a page view, such as signing up, starting a trial or downloading a file, with a name and optional details.",
    sections: [
      {
        id: "what-to-track",
        icon: "target",
        title: "What to track",
        blocks: [
          p("Track outcomes, not every click. Send the event when the thing has actually happened (the account was created, the form was accepted) rather than when a button is pressed, so failed attempts do not count."),
          list(
            "**Good names** are short verbs in the past tense, like `signup_completed` or `invite_sent`.",
            "**Properties** add detail you can filter by later, such as `{ plan: \"pro\" }`.",
            "**Never** put an email address or other personal details in an event or its properties.",
          ),
        ],
      },
      {
        id: "in-logbeam",
        icon: "code",
        title: "Sending one to LogBeam",
        blocks: [
          { kind: "code", label: "After the outcome succeeds", code: `logbeam("track", "signup_completed", { plan: "pro" });` },
          p("Event names start with a letter and use letters, digits, `.`, `_`, `:` or `-`, up to 100 characters. Properties never add to your event count. LogBeam also records clicks on outbound links and file downloads by itself. Server-side outcomes can be sent from your backend through the server events API."),
          p("Any custom event can become a [goal](/glossary/conversion-rate) or a step in a [funnel](/glossary/conversion-funnel). See the [install docs](/docs#custom-events)."),
        ],
      },
    ],
    related: ["conversion-rate", "conversion-funnel", "bounce-rate"],
  },
  {
    slug: "conversion-rate",
    term: "Conversion rate",
    category: "outcomes",
    icon: "target",
    question: "What is conversion rate?",
    description: "Conversion rate is the share of visitors who did what you wanted, such as buy or sign up. The formula, an example, and how LogBeam reports it.",
    definition: "Conversion rate is the share of visitors who completed an action you care about, such as buying, signing up or booking a call.",
    formula: "Conversion rate = visitors who completed the action ÷ all visitors × 100",
    sections: [
      {
        id: "example",
        icon: "chart",
        title: "A worked example",
        blocks: [
          p("A page gets 4,000 visitors in a month and 120 of them start a trial. The trial conversion rate is 120 ÷ 4,000 = **3%**. Count people, not actions: someone who signs up twice still counts once."),
          p("Make sure both numbers cover the same people and period. Dividing this month's sign-ups by last month's visitors, or by page views instead of visitors, gives a number that cannot be compared."),
          p("Work out your own with the [conversion rate calculator](/tools/conversion-rate-calculator), which also shows the range the true rate probably sits in, or compare two versions of a page with the [A/B test calculator](/tools/ab-test-calculator)."),
        ],
      },
      {
        id: "in-logbeam",
        icon: "target",
        title: "How LogBeam reports it",
        blocks: [
          p("LogBeam keeps the word **conversion** for real purchases. Everything else is a goal that visitors **reach**:"),
          list(
            "**Goals** (up to 50 per site) are a page or a [custom event](/glossary/custom-events). Each goal shows the visitors who completed it and its **rate**: those visitors out of all [unique visitors](/glossary/unique-visitors) in the period.",
            "**Purchase rate** on the Revenue page is paying customers out of all visitors, from the payments your provider reports.",
          ),
          p("To see where people drop out before the goal, use a [funnel](/glossary/conversion-funnel)."),
        ],
      },
    ],
    related: ["conversion-funnel", "custom-events", "revenue-per-visitor"],
  },
  {
    slug: "conversion-funnel",
    term: "Conversion funnel",
    category: "outcomes",
    icon: "funnel",
    question: "What is a conversion funnel?",
    description: "A conversion funnel is the ordered steps people take toward a goal, with how many drop out at each. How funnels are counted, time windows, and examples.",
    definition: "A conversion funnel is an ordered list of steps toward a goal, such as pricing page, signup, first project, with the number of people who reach each step and how many drop out between them.",
    sections: [
      {
        id: "reading",
        icon: "chart",
        title: "Reading a funnel",
        blocks: [
          p("The biggest drop between two steps is usually where to start. If 1,000 people view pricing, 300 start signup and 60 finish it, the step from starting to finishing signup loses 80% of people: a long form or an unexpected requirement is a good first guess."),
          p("Order matters: a person only counts at step 3 after they have done steps 1 and 2, in that order."),
        ],
      },
      {
        id: "in-logbeam",
        icon: "funnel",
        title: "How LogBeam counts it",
        blocks: [
          list(
            "Funnels have **2 to 8 steps**. A step is a page (exact, or a pattern where `*` matches one part of the path and `**` any number) or a custom event.",
            "A visitor counts at a step only after reaching the steps before it, in order.",
            "Each funnel has a finish window of 1, 2, 3, 7, 14 or 30 days, and shows the average time to finish.",
            "Funnels that span several days use **Product mode**, so the same visitor is recognised on each day.",
            "Up to 20 funnels per site, on every plan.",
          ),
        ],
      },
    ],
    related: ["conversion-rate", "custom-events", "exit-page"],
  },
  {
    slug: "first-touch-attribution",
    term: "First-touch attribution",
    category: "outcomes",
    icon: "coin",
    question: "What is first-touch attribution?",
    description: "First-touch attribution credits a sale to the source of the buyer's first visit. How it compares with last-touch, and how LogBeam credits revenue.",
    definition: "First-touch attribution gives the credit for a sale to whatever brought the buyer to the site the first time: the source, campaign or landing page of their first visit.",
    sections: [
      {
        id: "first-vs-last",
        icon: "route",
        title: "First touch or last touch?",
        blocks: [
          p("Someone finds you through a blog post on Google, comes back a week later from your newsletter, and buys. **First touch** credits Google, the source that found the customer. **Last touch** credits the newsletter, the source that closed the sale."),
          p("First touch answers \"which channels bring in new customers?\", which is usually the question behind spending on content and ads. No single model is the truth; pick one and read it the same way every month."),
        ],
      },
      {
        id: "in-logbeam",
        icon: "coin",
        title: "How LogBeam credits revenue",
        blocks: [
          list(
            "Your payment provider (Stripe, Dodo Payments or Polar) reports each payment to LogBeam through a signed webhook, carrying the visitor's anonymous id.",
            "LogBeam credits the payment to that visitor's **first visit in the 30 days before it**: its source, campaign and landing page.",
            "A refund is taken off the same source that earned the sale, so the numbers are net.",
            "Payments with no visitor id still count toward revenue, without a source.",
          ),
          p("It uses **Product mode**, which keeps the anonymous id that links a visit last week to a payment today. See [revenue attribution](/features/revenue-attribution)."),
        ],
      },
    ],
    related: ["revenue-per-visitor", "utm-parameters", "landing-page"],
  },
  {
    slug: "revenue-per-visitor",
    term: "Revenue per visitor",
    category: "outcomes",
    icon: "coin",
    question: "What is revenue per visitor?",
    description: "Revenue per visitor is net revenue divided by visitors in the same period. The formula, why it beats conversion rate alone, and how LogBeam shows it.",
    definition: "Revenue per visitor (RPV) is how much money a site makes for each visitor: net revenue in a period divided by the visitors in that period.",
    formula: "Revenue per visitor = net revenue ÷ unique visitors",
    sections: [
      {
        id: "why",
        icon: "bulb",
        title: "Why it is worth watching",
        blocks: [
          p("Revenue per visitor combines how many people buy with how much they spend. A price rise can lower the purchase rate and still raise revenue per visitor; a discount can do the opposite. It also lets you compare sources fairly: a channel with fewer visitors can be worth more if each visitor is worth more."),
          p("Example: $6,000 of net revenue from 12,000 visitors is $0.50 per visitor."),
        ],
      },
      {
        id: "in-logbeam",
        icon: "chart",
        title: "How LogBeam shows it",
        blocks: [
          p("Once payments arrive, the Revenue page shows net revenue (after refunds), revenue per visitor and purchase rate, each with its change against the previous period. The change is only shown when both periods are in the same currency."),
        ],
      },
    ],
    related: ["first-touch-attribution", "conversion-rate", "unique-visitors"],
  },
  {
    slug: "returning-visitors",
    term: "Returning visitors",
    category: "outcomes",
    icon: "person",
    question: "What are returning visitors?",
    description: "Returning visitors are people who had visited the site before. How new and returning visitors are told apart, why cookie-free tools differ, and LogBeam's rule.",
    definition: "A returning visitor is someone who had already visited the site on an earlier day. Everyone else is a new visitor.",
    sections: [
      {
        id: "needs-memory",
        icon: "help",
        title: "It needs something to remember",
        blocks: [
          p("Telling new from returning needs an id that lasts between visits, such as a cookie or an id in the browser's storage. A cookie-free method that resets every day cannot know whether today's visitor came yesterday, and an honest tool says so instead of calling everyone new."),
        ],
      },
      {
        id: "in-logbeam",
        icon: "chart",
        title: "How LogBeam counts it",
        blocks: [
          list(
            "A visit is **returning** when the same visitor had a page view on an earlier day, at any time before, not only inside the chosen period.",
            "In **Product mode** the anonymous id makes that possible.",
            "In **Private mode** each visitor gets a new id every day, so those visits are counted as **unknown**, never as new.",
            "New, returning and unknown add up to the same visits the Overview shows.",
          ),
        ],
      },
    ],
    related: ["user-retention", "unique-visitors", "cookieless-tracking"],
  },
  {
    slug: "user-retention",
    term: "User retention",
    category: "outcomes",
    icon: "calendar",
    question: "What is user retention?",
    description: "User retention is the share of people who come back in the weeks after their first visit. How a weekly retention grid works and how to read one.",
    definition: "User retention is the share of people who come back after their first visit. It is usually shown as a grid: one row per week of first visits, and the share of that group who returned in each week after.",
    sections: [
      {
        id: "reading",
        icon: "chart",
        title: "Reading a retention grid",
        blocks: [
          p("Each row is a cohort: everyone whose first visit fell in one week. The first cell is the cohort itself; the next cells show what share came back one week later, two weeks later, and so on. Reading down a column compares cohorts: if newer cohorts come back more often in week 1, something you changed is working."),
          p("Most sites see a steep drop after the first week and a flatter line after that. The height of that flat part is what you are trying to raise."),
        ],
      },
      {
        id: "in-logbeam",
        icon: "calendar",
        title: "How LogBeam shows it",
        blocks: [
          p("The **Returning** page has a weekly retention grid of up to 26 weeks (Monday to Sunday in the site's time zone), with the average return rate for each week after the first. It needs **Product mode**, because only a lasting anonymous id can recognise someone weeks later. See [returning visitors](/glossary/returning-visitors)."),
        ],
      },
    ],
    related: ["returning-visitors", "unique-visitors", "conversion-funnel"],
  },
];
