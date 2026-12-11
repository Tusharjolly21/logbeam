import { list, p, type GlossaryTerm } from "./types";

/**
 * Site quality and privacy. Add-on rules from packages/script (vitals, scroll, problems: 3 clicks within 1 s and
 * 30 px) and lib/stats (vitals.ts p75 and Google's thresholds, scroll.ts 75% = read); privacy from
 * packages/shared/privacy.ts and the collector.
 */
export const QUALITY_TERMS: readonly GlossaryTerm[] = [
  {
    slug: "core-web-vitals",
    term: "Core Web Vitals",
    category: "quality",
    icon: "pulse",
    question: "What are Core Web Vitals?",
    description: "Core Web Vitals are Google's measures of how fast, responsive and stable a page feels: LCP, INP and CLS. Thresholds, and how to measure them on real visits.",
    definition: "Core Web Vitals are three measures Google uses for how a page feels to real visitors: Largest Contentful Paint (loading), Interaction to Next Paint (responsiveness) and Cumulative Layout Shift (visual stability).",
    sections: [
      {
        id: "thresholds",
        icon: "check",
        title: "The metrics and their thresholds",
        blocks: [
          {
            kind: "table",
            head: ["Metric", "Good", "Poor", "What it measures"],
            rows: [
              ["LCP", "2.5 s or less", "over 4 s", "When the largest image or text block has appeared."],
              ["INP", "200 ms or less", "over 500 ms", "How long the page takes to respond to clicks, taps and keys."],
              ["CLS", "0.1 or less", "over 0.25", "How much the layout jumps while loading."],
              ["FCP", "1.8 s or less", "over 3 s", "When anything first appears. Not a Core Web Vital, but useful."],
              ["TTFB", "0.8 s or less", "over 1.8 s", "How long the server takes to start answering."],
            ],
          },
          p("Each score is the **75th percentile**: the value three quarters of page loads beat. A page passes when its 75th percentile is in the good range."),
        ],
      },
      {
        id: "in-logbeam",
        icon: "chart",
        title: "Measuring them with LogBeam",
        blocks: [
          p("The optional vitals add-on measures all five on real visits, once per page load, and the **Vitals** page shows each one's 75th percentile, how many loads were good, needing improvement or poor, and the slowest pages. Add it next to the main tag:"),
          { kind: "code", label: "Next to the LogBeam tag", code: `<script defer src="https://cdn.logbeam.io/vitals.js"></script>` },
          p("Vitals measurements are not page views or custom events: they never change your traffic numbers, never end a [bounce](/glossary/bounce-rate), and never count toward your plan's events."),
        ],
      },
    ],
    related: ["scroll-depth", "bounce-rate", "rage-clicks"],
  },
  {
    slug: "scroll-depth",
    term: "Scroll depth",
    category: "quality",
    icon: "eye",
    question: "What is scroll depth?",
    description: "Scroll depth is how far down a page visitors scroll, as a percentage. How it is measured, what counts as reading a page, and how LogBeam reports it.",
    definition: "Scroll depth is how far down a page a visitor scrolled, as a percentage of the page's height. Averaged over visits, it shows how much of a page people actually see.",
    sections: [
      {
        id: "using-it",
        icon: "bulb",
        title: "What it tells you",
        blocks: [
          p("A long article where most people stop at 30% has a problem near that point: a weak section, a wall of text, or a call to action that ends the read. On a landing page, low scroll depth with a good conversion rate is fine; people found what they needed near the top."),
        ],
      },
      {
        id: "in-logbeam",
        icon: "chart",
        title: "How LogBeam measures it",
        blocks: [
          list(
            "The optional scroll add-on sends one measurement per page view: the deepest point reached, as a whole percent.",
            "The report shows each page's average depth, and the share of page views that reached **75%**, which LogBeam counts as having read the page.",
            "Like the other add-ons, it never changes traffic numbers or your plan's events.",
          ),
          { kind: "code", label: "Next to the LogBeam tag", code: `<script defer src="https://cdn.logbeam.io/scroll.js"></script>` },
        ],
      },
    ],
    related: ["visit-duration", "core-web-vitals", "bounce-rate"],
  },
  {
    slug: "rage-clicks",
    term: "Rage clicks",
    category: "quality",
    icon: "ban",
    question: "What are rage clicks?",
    description: "Rage clicks are rapid repeated clicks on the same spot, a sign that something looks clickable but does not work. How they are detected and how to fix them.",
    definition: "A rage click is a burst of rapid clicks on the same spot, the way people click when something looks like it should work and does not.",
    sections: [
      {
        id: "causes",
        icon: "help",
        title: "Common causes",
        blocks: [
          list(
            "Text or images that look like links or buttons but are not.",
            "Buttons that respond slowly, with no sign that anything is happening.",
            "Broken buttons, often after a release.",
            "Elements covered by something invisible, such as a banner's empty area.",
          ),
        ],
      },
      {
        id: "in-logbeam",
        icon: "chart",
        title: "How LogBeam detects them",
        blocks: [
          p("The optional problems add-on counts a rage click when there are **3 or more clicks within a second of each other, within 30 pixels** of the first. It describes the element clicked (never anything typed) and the **Problems** page lists the worst spots by page."),
          { kind: "code", label: "Next to the LogBeam tag", code: `<script defer src="https://cdn.logbeam.io/problems.js"></script>` },
          p("The same add-on also reports [pages that were not found](/glossary/404-errors) and [forms people left](/glossary/form-abandonment)."),
        ],
      },
    ],
    related: ["form-abandonment", "404-errors", "core-web-vitals"],
  },
  {
    slug: "form-abandonment",
    term: "Form abandonment",
    category: "quality",
    icon: "note",
    question: "What is form abandonment?",
    description: "Form abandonment is when someone starts filling in a form and leaves without sending it. How to measure it without reading what people type, and how to fix it.",
    definition: "Form abandonment is when a visitor starts filling in a form, such as a signup or checkout, and leaves without sending it.",
    sections: [
      {
        id: "fixes",
        icon: "target",
        title: "What usually helps",
        blocks: [
          list(
            "Ask for fewer fields. Every optional field is a reason to stop.",
            "Look at the last field people touch before leaving: it is often the one asking for something unexpected, like a phone number.",
            "Show errors next to the field as people type, not after they submit.",
          ),
        ],
      },
      {
        id: "in-logbeam",
        icon: "chart",
        title: "How LogBeam measures it",
        blocks: [
          p("The optional problems add-on notices forms that were started and left, and records the **last field touched**. Forms and fields are named by their id, name or label: nothing a visitor types is ever read. If someone leaves a form and later comes back to send it, the send is marked as a return."),
          p("The **Problems** page lists the forms left most often. Forms left by pressing the browser's back button are not counted, because the page changes before any script hears of it."),
        ],
      },
    ],
    related: ["rage-clicks", "conversion-funnel", "exit-page"],
  },
  {
    slug: "404-errors",
    term: "404 errors",
    category: "quality",
    icon: "ban",
    question: "What is a 404 error?",
    description: "A 404 error means the page asked for does not exist. Why broken links cost visitors, how to find who links to missing pages, and how LogBeam reports them.",
    definition: "A 404 error is the answer a server gives when the page asked for does not exist, usually because of a broken link, a mistyped address or a page that moved.",
    sections: [
      {
        id: "why",
        icon: "bulb",
        title: "Why they matter",
        blocks: [
          p("Every 404 is a visitor who wanted something and did not get it. A missing page that other sites link to also wastes the visits those links send. The fix is usually a redirect from the old address to the page that replaced it."),
        ],
      },
      {
        id: "in-logbeam",
        icon: "chart",
        title: "How LogBeam finds them",
        blocks: [
          p("The optional problems add-on reports a page as not found when the server answered 404, when its title or main heading says \"not found\", or when it carries `<meta name=\"logbeam-404\">`. Each report includes where the visitor came from: a page on your site, or the other site's host, so you can fix the link at its source."),
          p("The **Problems** page lists the missing pages people reached and how often."),
        ],
      },
    ],
    related: ["rage-clicks", "referrer", "exit-page"],
  },
  {
    slug: "cookieless-tracking",
    term: "Cookieless tracking",
    category: "privacy",
    icon: "shield",
    question: "What is cookieless tracking?",
    description: "Cookieless tracking counts visitors without storing cookies or ids in the browser. How it works with a daily hash, what it can and cannot measure.",
    definition: "Cookieless tracking counts visits without putting a cookie or any other id on the visitor's device. Visitors are told apart on the server instead, usually with a hash that changes every day.",
    sections: [
      {
        id: "how",
        icon: "key",
        title: "How it works",
        blocks: [
          p("For each request, the server mixes things the request already carries (such as the IP address and browser) with the site and a secret that changes daily, and keeps only the resulting hash. Two page views with the same hash on the same day belong to the same visitor. The next day the secret changes, so nobody can be followed from one day to the next."),
          p("The trade-off: a cookie-free method cannot tell whether today's visitor came last week, so [returning visitors](/glossary/returning-visitors), multi-day funnels and revenue attribution need a lasting id."),
        ],
      },
      {
        id: "in-logbeam",
        icon: "shield",
        title: "LogBeam's Private mode",
        blocks: [
          list(
            "A keyed hash (HMAC-SHA-256) of the day, your site, the IP address and the browser's user agent. The key changes daily.",
            "No cookies and no local storage. IP addresses are never stored.",
            "Query strings are dropped, except UTM tags and `ref`, so emails or tokens in links never reach your reports.",
          ),
          p("When a site needs to recognise people across days, it can switch to **Product mode**, which keeps an anonymous id in local storage. See [cookieless analytics](/features/cookieless-analytics)."),
        ],
      },
    ],
    related: ["do-not-track", "ip-anonymization", "unique-visitors"],
  },
  {
    slug: "do-not-track",
    term: "Do Not Track",
    category: "privacy",
    icon: "ban",
    question: "What is Do Not Track?",
    description: "Do Not Track is a browser setting that asks sites not to track the visitor. Which browsers send it, why most tools ignore it, and how LogBeam respects it.",
    definition: "Do Not Track (DNT) is a browser setting that sends a signal with each request asking websites not to track the visitor.",
    sections: [
      {
        id: "status",
        icon: "help",
        title: "Where it stands",
        blocks: [
          p("DNT was never made a binding standard, and most advertising and analytics tools ignore it. Some browsers have dropped the setting in favour of Global Privacy Control, a newer signal with a firmer legal footing in some places."),
        ],
      },
      {
        id: "in-logbeam",
        icon: "shield",
        title: "How LogBeam treats it",
        blocks: [
          p("The LogBeam script **respects Do Not Track by default**: a browser that sends it sends no events at all. A site can turn that off with `data-dnt=\"false\"` on the tag, if its own policy allows."),
          p("Testing your own install with DNT on? That is why nothing shows up. To see what your browser sends, type `navigator.doNotTrack` in its developer console: `\"1\"` means the setting is on. See [Check that it works](/docs#check)."),
        ],
      },
    ],
    related: ["cookieless-tracking", "ip-anonymization", "unique-visitors"],
  },
  {
    slug: "ip-anonymization",
    term: "IP anonymization",
    category: "privacy",
    icon: "lock",
    question: "What is IP anonymization?",
    description: "IP anonymization removes or masks visitors' IP addresses before analytics stores them. Truncation versus never storing, and what LogBeam keeps.",
    definition: "IP anonymization means not keeping visitors' full IP addresses: either cutting off the last part before storing them, or not storing them at all.",
    sections: [
      {
        id: "two-ways",
        icon: "lock",
        title: "Masking or not storing",
        blocks: [
          p("Masking keeps most of the address, for example `203.0.113.0` instead of `203.0.113.42`. It hides the exact device but still keeps something tied to a network. Not storing the address at all removes the question: there is nothing to mask, leak or hand over."),
        ],
      },
      {
        id: "questions",
        icon: "help",
        title: "Questions to ask any analytics tool",
        blocks: [
          list(
            "Is the full address kept anywhere, including server logs and backups?",
            "Is the address used to build an id that lasts longer than a day?",
            "Which other companies (hosting, CDN) see it on the way, and what do they keep?",
          ),
        ],
      },
      {
        id: "in-logbeam",
        icon: "shield",
        title: "What LogBeam keeps",
        blocks: [
          p("LogBeam never stores IP addresses. In Private mode the address is one input to the daily visitor hash while the request is handled, and then it is dropped. Country, region and city come from the hosting network, which works them out from the connection; LogBeam's code does not read the address for them."),
        ],
      },
    ],
    related: ["cookieless-tracking", "do-not-track", "unique-visitors"],
  },
];
