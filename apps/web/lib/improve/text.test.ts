import { describe, expect, it } from "vitest";
import { CHECK_AREAS, type Check } from "./checks";
import { checkLine, tipWords } from "./text";
import type { Tip } from "./types";
import { tipCard } from "./view";

const TIPS: Tip[] = [
  { kind: "broken_page", path: "/old-pricing", hits: 34, from: { source: "www.google.com", hits: 20 }, last: "", impact: 34 },
  { kind: "broken_page", path: "/a", hits: 3, from: { source: "/blog", hits: 2 }, last: "", impact: 3 },
  { kind: "rage_click", path: "/pricing", target: 'button "Start free trial"', bursts: 12, clicks: 60, visitors: 8, impact: 8 },
  { kind: "form_left", path: "/signup", form: "#signup-form", started: 40, left: 18, stoppedAt: { field: "phone", count: 11 }, impact: 18 },
  { kind: "slow_page", path: "/blog", metric: "lcp", samples: 120, poor: 46, impact: 46 },
  { kind: "slow_page", path: "/", metric: "inp", samples: 100, poor: 31, impact: 31 },
  { kind: "slow_page", path: "/docs", metric: "cls", samples: 100, poor: 29, impact: 29 },
  { kind: "landing_bounce", path: "/pricing", page: { sessions: 400, bounces: 288 }, rest: { sessions: 800, bounces: 328 }, impact: 124 },
  { kind: "device_bounce", worse: "mobile", better: "desktop", worseStats: { sessions: 400, bounces: 272 }, betterStats: { sessions: 600, bounces: 270 }, impact: 92 },
  { kind: "funnel_leak", funnelId: "f1", funnel: "Signup", from: "Visit pricing", to: "Open signup", step: 1, reached: 300, went: 40, impact: 260 },
  { kind: "buyer_source", direction: "more", source: "reddit.com", buyers: 8, allBuyers: 20, visits: 100, allVisits: 1000, revenueCents: 8000, currency: "USD", impact: 6 },
  { kind: "buyer_source", direction: "fewer", source: "news.ycombinator.com", buyers: 0, allBuyers: 40, visits: 400, allVisits: 1000, revenueCents: 0, currency: "USD", impact: 16 },
];

describe("tipWords", () => {
  it("words every tip with its own numbers", () => {
    expect(TIPS.map((t) => tipWords(t))).toMatchInlineSnapshot(`
      [
        {
          "detail": "20 of them came from Google.",
          "figure": "34",
          "figureLabel": "visits",
          "sentence": "34 visits landed on /old-pricing, a page that was not found.",
          "title": "Fix or redirect /old-pricing",
        },
        {
          "detail": "2 of them came from a link on /blog.",
          "figure": "3",
          "figureLabel": "visits",
          "sentence": "3 visits landed on /a, a page that was not found.",
          "title": "Fix or redirect /a",
        },
        {
          "detail": "Often a slow button, or something that looks clickable but isn't.",
          "figure": "8",
          "figureLabel": "visitors",
          "sentence": "8 visitors clicked it over and over: 12 bursts of 3 or more quick clicks.",
          "title": "Check the "Start free trial" button on /pricing",
        },
        {
          "detail": "The field people stopped at most: "phone" (11 of 18). What they typed is never recorded.",
          "figure": "45%",
          "figureLabel": "left",
          "sentence": "People left it without sending 18 of the 40 times they started it (45%).",
          "title": "Make the signup form on /signup easier to finish",
        },
        {
          "detail": "Google counts over 4 s as poor and up to 2.5 s as good.",
          "figure": "38%",
          "figureLabel": "poor",
          "sentence": "46 of 120 page loads (38%) took longer than 4 s to show the main content.",
          "title": "Speed up /blog",
        },
        {
          "detail": "Google counts over 500 ms as poor and up to 200 ms as good.",
          "figure": "31%",
          "figureLabel": "poor",
          "sentence": "On 31 of 100 page loads (31%), a click, tap or key press took longer than 500 ms to show a response.",
          "title": "Make the home page respond faster",
        },
        {
          "detail": "Google counts over 0.25 as poor and up to 0.1 as good.",
          "figure": "29%",
          "figureLabel": "poor",
          "sentence": "On 29 of 100 page loads (29%), the layout shifted by more than 0.25.",
          "title": "Stop /docs from jumping while it loads",
        },
        {
          "detail": "400 sessions started there. A bounce is a session with one page view and nothing else.",
          "figure": "72%",
          "figureLabel": "bounce rate",
          "sentence": "Bounce rate is 72% for visits that start on /pricing, against 41% for visits that start anywhere else.",
          "title": "Give visitors a next step on /pricing",
        },
        {
          "detail": "400 sessions on phones, 600 on computers. A bounce is a session with one page view and nothing else.",
          "figure": "68%",
          "figureLabel": "bounce on phones",
          "sentence": "Bounce rate is 68% on phones, against 45% on computers.",
          "title": "Check your site on a phone",
        },
        {
          "detail": "In your funnel "Signup", this step loses the biggest share of people.",
          "figure": "87%",
          "figureLabel": "stop here",
          "sentence": "Of 300 visitors who reached "Visit pricing", 260 (87%) did not go on to "Open signup".",
          "title": "Help people get from "Visit pricing" to "Open signup"",
        },
        {
          "detail": "For 8 of 20 buyers, the first visit in the 30 days before paying came from Reddit. 100 of 1,000 visitors came from it.",
          "figure": "40%",
          "figureLabel": "of buyers",
          "sentence": "Reddit brought 40% of your buyers but 10% of your visitors.",
          "title": "Get more visitors from Reddit",
        },
        {
          "detail": "For none of the 40 buyers, the first visit in the 30 days before paying came from Hacker News. 400 of 1,000 visitors came from it.",
          "figure": "0%",
          "figureLabel": "of buyers",
          "sentence": "Hacker News brought 40% of your visitors but none of your buyers.",
          "title": "Find out why visitors from Hacker News rarely buy",
        },
      ]
    `);
  });

  it("never calls a funnel step or a goal a conversion", () => {
    for (const t of TIPS) expect(JSON.stringify(tipWords(t))).not.toMatch(/conver/i);
  });
});

describe("checkLine", () => {
  it("has a sentence for every state of every area", () => {
    const whys: Check[] = CHECK_AREAS.flatMap((area): Check[] => [
      { area, state: "found", tips: 2, why: "tips" },
      { area, state: "failed", tips: 0, why: "error" },
      { area, state: "clear", tips: 0, why: "checked", looked: 3 },
    ]);
    for (const c of whys) expect(checkLine(c)).toMatch(/\.$/);
    expect(checkLine({ area: "landing", state: "clear", tips: 0, why: "checked", looked: 1 })).toBe("Your busiest landing page doesn't bounce far more than the rest of the site.");
    expect(checkLine({ area: "buyers", state: "thin", tips: 0, why: "few_buyers", buyers: 1 })).toBe("1 buyer so far. Needs 10 to compare sources.");
    expect(checkLine({ area: "problems", state: "off", tips: 0, why: "never_sent" })).toMatch(/add-on/);
  });
});

describe("tipCard", () => {
  const params = { range: "30d", f_page: "/x" };

  it("links each tip to the report with the same numbers, keeping only the date range", () => {
    expect(TIPS.map((t) => [t.kind, tipCard(t, "s1", params).href])).toEqual([
      ["broken_page", "/dashboard/s1/problems?range=30d"],
      ["broken_page", "/dashboard/s1/problems?range=30d"],
      ["rage_click", "/dashboard/s1/problems?range=30d"],
      ["form_left", "/dashboard/s1/problems?range=30d"],
      ["slow_page", "/dashboard/s1/vitals?metric=lcp&range=30d"],
      ["slow_page", "/dashboard/s1/vitals?metric=inp&range=30d"],
      ["slow_page", "/dashboard/s1/vitals?metric=cls&range=30d"],
      ["landing_bounce", "/dashboard/s1?f_entry_page=%2Fpricing&range=30d"],
      ["device_bounce", "/dashboard/s1?f_device=mobile&range=30d"],
      ["funnel_leak", "/dashboard/s1/funnels?funnel=f1&range=30d"],
      ["buyer_source", expect.stringMatching(/^\/dashboard\/s1\/revenue\?range=30d&row=.+&tab=attribution$/)],
      ["buyer_source", expect.stringMatching(/^\/dashboard\/s1\/revenue\?range=30d&row=.+&tab=attribution$/)],
    ]);
  });

  it("leads with a logo for sources and an icon for everything else, never a letter", () => {
    expect(tipCard(TIPS[10]!, "s1", params).mark).toEqual({ kind: "source", key: "reddit.com" });
    expect(tipCard(TIPS[8]!, "s1", params).mark).toEqual({ kind: "icon", icon: "mobile" });
  });

  it("gives every tip its own id", () => {
    const ids = TIPS.map((t) => tipCard(t, "s1", params).id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
