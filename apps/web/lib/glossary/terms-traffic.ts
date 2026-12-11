import { list, p, type GlossaryTerm } from "./types";

/** Traffic: what a visit is made of. Counting rules from lib/stats (metrics.ts, sessions.ts, clickhouse.ts). */
export const TRAFFIC_TERMS: readonly GlossaryTerm[] = [
  {
    slug: "page-view",
    term: "Page view",
    category: "traffic",
    icon: "file",
    question: "What is a page view?",
    description: "A page view is one load of a page in a visitor's browser. What counts as one, how single-page apps and reloads are handled, and how LogBeam counts it.",
    definition: "A page view is one showing of a page to a visitor: each time a browser loads a page, or a single-page app moves to a new address, analytics records one page view.",
    sections: [
      {
        id: "what-counts",
        icon: "check",
        title: "What counts as a page view",
        blocks: [
          p("Every load of a page counts, including a second visit to the same page by the same person. That makes page views a measure of how much was read, not of how many people read it: ten page views can be ten people or one person clicking around."),
          p("On sites built as single-page apps (React, Vue, Next.js and the like), moving to another page does not reload it. A good tracker still records a page view each time the address changes through the browser's History API."),
        ],
      },
      {
        id: "in-logbeam",
        icon: "chart",
        title: "How LogBeam counts it",
        blocks: [
          list(
            "One page view per page load, and one per client-side navigation to a new address.",
            "Changes to the `#hash` alone are not page views, and repeating the same address is skipped.",
            "A page Chrome prepares in the background (prerendering) is only counted if the visitor actually opens it.",
            "Each page view has an id, so a request the browser retries is counted once.",
            "Query strings are dropped before storing, except UTM tags and `ref`, so the same page is not split into many rows.",
          ),
        ],
      },
      {
        id: "reading-it",
        icon: "bulb",
        title: "Reading it well",
        blocks: [
          p("Read page views next to [unique visitors](/glossary/unique-visitors). Page views divided by visitors (views per visitor) tells you how far people go: a rise usually means people find a next page worth opening."),
        ],
      },
    ],
    related: ["unique-visitors", "session", "landing-page"],
  },
  {
    slug: "unique-visitors",
    term: "Unique visitors",
    category: "traffic",
    icon: "people",
    question: "What are unique visitors?",
    description: "Unique visitors are the number of different people who visited a site in a period. How they are counted with and without cookies, and what LogBeam counts.",
    definition: "Unique visitors are the number of different people who came to a site in a period, each counted once however many pages they opened.",
    sections: [
      {
        id: "how-tools-count",
        icon: "person",
        title: "How tools tell people apart",
        blocks: [
          p("A tool needs something that stays the same for one person between page views. Most use a cookie or an id in the browser's storage. Cookie-free tools instead make a hash from things the request already carries, such as the IP address and browser, mixed with a secret that changes every day."),
          p("No method is exact: the same person on a phone and a laptop counts twice, and people who clear their cookies count again. Treat unique visitors as a close estimate, and compare it with itself over time."),
        ],
      },
      {
        id: "in-logbeam",
        icon: "chart",
        title: "How LogBeam counts it",
        blocks: [
          p("LogBeam counts each visitor **once per day** in the site's time zone, and adds the days up. Someone who visits on Monday and again on Friday counts as two in a weekly total."),
          list(
            "**Private mode** (the default) identifies a visitor with a keyed hash of the day, the site, the IP address and the browser. The hash changes every day and the IP address is never stored, so the same person on two days cannot be linked.",
            "**Product mode** keeps an anonymous id in the browser's local storage. Totals use the same once-per-day rule, so they compare with Private mode, and the id also tells [returning visitors](/glossary/returning-visitors) apart.",
          ),
        ],
      },
    ],
    related: ["page-view", "returning-visitors", "cookieless-tracking"],
  },
  {
    slug: "session",
    term: "Session",
    category: "traffic",
    icon: "clock",
    question: "What is a session in web analytics?",
    description: "A session, or visit, is one stretch of activity by one visitor, ending after 30 minutes without a page view or event. How sessions are split and counted.",
    definition: "A session, also called a visit, is one stretch of activity by one visitor: the pages and events from their arrival until they stop for a while, usually 30 minutes.",
    sections: [
      {
        id: "how-it-ends",
        icon: "clock",
        title: "When a session ends",
        blocks: [
          p("Most tools end a session after 30 minutes without activity. A visitor who reads for ten minutes, leaves for an hour and comes back has two sessions. Sessions are the base for [bounce rate](/glossary/bounce-rate) and [visit duration](/glossary/visit-duration)."),
        ],
      },
      {
        id: "in-logbeam",
        icon: "chart",
        title: "How LogBeam counts it",
        blocks: [
          p("LogBeam works sessions out from the events themselves, so they exist in Private mode too, where nothing is stored in the browser. It takes one visitor's page views and events on one day (in the site's time zone) and splits them wherever two are more than **30 minutes** apart."),
          p("Sessions do not cross midnight in the site's time zone, because Private mode's visitor hash changes then."),
        ],
      },
    ],
    related: ["bounce-rate", "visit-duration", "unique-visitors"],
  },
  {
    slug: "bounce-rate",
    term: "Bounce rate",
    category: "traffic",
    icon: "enter",
    question: "What is bounce rate?",
    description: "Bounce rate is the share of visits that saw one page and did nothing else. The formula, what a good bounce rate is, and how LogBeam counts a bounce.",
    definition: "Bounce rate is the share of visits that ended after one page with no other interaction: people who arrived and left without going further.",
    formula: "Bounce rate = single-page visits with no interaction ÷ all visits × 100",
    sections: [
      {
        id: "good-or-bad",
        icon: "bulb",
        title: "Is a high bounce rate bad?",
        blocks: [
          p("It depends on the page. A blog post that answers a question in one page can have a high bounce rate and still do its job. A pricing or signup page with a high bounce rate usually means people did not find the next step."),
          p("Compare a page with itself over time, and pages of the same kind with each other, rather than with an industry number."),
        ],
      },
      {
        id: "in-logbeam",
        icon: "chart",
        title: "How LogBeam counts it",
        blocks: [
          p("A bounce is a [session](/glossary/session) with exactly **one page view and no custom event**. Clicking a button you track, or any other event you send, means the visit did not bounce."),
          p("Measurements from the optional add-ons, such as [Core Web Vitals](/glossary/core-web-vitals) and [scroll depth](/glossary/scroll-depth), never end a bounce: they are not something the visitor chose to do."),
          p("When you filter by a page, bounce rate is worked out over the whole visits that included that page."),
        ],
      },
      {
        id: "lower-it",
        icon: "target",
        title: "Ways to lower it",
        blocks: [
          list(
            "Match the page to the link that brought people: the ad, post or search result should promise what the page delivers.",
            "Put one clear next step near the top, and link to related pages.",
            "Make the page fast. Slow pages lose people before they read anything.",
          ),
        ],
      },
    ],
    related: ["session", "visit-duration", "landing-page"],
  },
  {
    slug: "visit-duration",
    term: "Visit duration",
    category: "traffic",
    icon: "clock",
    question: "What is visit duration?",
    description: "Visit duration is how long a visit lasts, from its first page view to its last action. Why one-page visits have no duration, and how LogBeam reports it.",
    definition: "Visit duration, or session duration, is the time from the first page view of a visit to its last recorded action.",
    sections: [
      {
        id: "the-catch",
        icon: "help",
        title: "Why it is never exact",
        blocks: [
          p("A tool only knows when something happens. It sees the first page view and the last event, not the moment someone closes the tab. A visit with a single page view has no second time to measure against, so its length is unknown, not zero."),
        ],
      },
      {
        id: "in-logbeam",
        icon: "chart",
        title: "How LogBeam reports it",
        blocks: [
          p("LogBeam shows the **median** visit duration: half of visits were shorter and half longer. A median is not pulled up by the one tab left open all afternoon, the way an average is."),
          p("Only visits with at least two page views or events are measured. One-page visits are left out rather than counted as zero seconds."),
        ],
      },
    ],
    related: ["session", "bounce-rate", "scroll-depth"],
  },
  {
    slug: "landing-page",
    term: "Landing page",
    category: "traffic",
    icon: "enter",
    question: "What is a landing page in analytics?",
    description: "A landing page, or entry page, is the first page a visitor sees on a site. How analytics reports landing pages, and why they matter for revenue.",
    definition: "A landing page, also called an entry page, is the first page someone sees when they arrive on a site. In analytics it is reported per visit.",
    sections: [
      {
        id: "why",
        icon: "bulb",
        title: "Why landing pages matter",
        blocks: [
          p("The landing page is where a visitor's first impression happens. Ranking landing pages by visits shows which pages bring people in from search, posts and ads. Ranking them by sign-ups or revenue shows which ones actually work."),
        ],
      },
      {
        id: "in-logbeam",
        icon: "chart",
        title: "How LogBeam reports it",
        blocks: [
          p("The Pages card's **Entry pages** tab lists the first page of each visit. When the site has sold something in the period, the tab also shows the revenue each landing page brought in, through [first-touch attribution](/glossary/first-touch-attribution)."),
          p("The Revenue page can rank landing pages by net revenue. Click any page to open its own report."),
        ],
      },
    ],
    related: ["exit-page", "first-touch-attribution", "bounce-rate"],
  },
  {
    slug: "exit-page",
    term: "Exit page",
    category: "traffic",
    icon: "external",
    question: "What is an exit page?",
    description: "An exit page is the last page a visitor saw before leaving the site. How to read exit pages, exit rate, and where LogBeam shows them.",
    definition: "An exit page is the last page someone viewed before they left the site. Every visit has one exit page.",
    sections: [
      {
        id: "reading-it",
        icon: "bulb",
        title: "Reading exit pages",
        blocks: [
          p("A page that many visits end on is not always a problem: a thank-you page or an article people finished reading is a natural place to leave. It is worth a look when people leave from a step that should lead somewhere, such as pricing or the middle of a signup."),
          p("Exit rate puts it in proportion: exits from a page divided by all views of that page. For an ordered path, such as a checkout, a [funnel](/glossary/conversion-funnel) shows the drop between each step more clearly."),
        ],
      },
      {
        id: "in-logbeam",
        icon: "chart",
        title: "Where LogBeam shows it",
        blocks: [p("The Pages card's **Exit pages** tab lists the last page of each visit. Journeys show the paths people take before they leave.")],
      },
    ],
    related: ["landing-page", "conversion-funnel", "bounce-rate"],
  },
];
