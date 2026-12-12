import { describe, expect, it } from "vitest";
import type { ProblemsReport } from "../stats/problems";
import type { VitalsRow } from "../stats/vitals";
import { buyerTips } from "./buyers";
import { checksOf } from "./checks";
import { funnelTips } from "./funnels";
import { pickTips } from "./pick";
import { problemTips } from "./problems";
import { speedTips } from "./speed";
import type { ImproveInput, Tip } from "./types";
import { deviceTips, landingTips } from "./visits";

const EMPTY: ImproveInput = { problems: null, speed: null, landing: null, devices: null, funnels: null, buyers: null };

function report(over: Partial<ProblemsReport> = {}): ProblemsReport {
  return { notFound: { hits: 0, pages: [] }, rage: { bursts: 0, spots: [] }, forms: { started: 0, left: 0, forms: [] }, ...over };
}

const vital = (key: string, samples: number, poor: number): VitalsRow => ({ key, samples, poor, good: samples - poor, needs: 0, p75: null });

describe("problemTips", () => {
  it("lists broken pages from 3 visits, naming the place that sent most of them", () => {
    const tips = problemTips(
      report({
        notFound: {
          hits: 40,
          pages: [
            { path: "/old-pricing", hits: 34, last: "2026-12-11T10:00:00Z", sources: [{ from: "google.com", hits: 20 }, { from: "", hits: 14 }] },
            { path: "/blog/x", hits: 4, last: "2026-12-10T10:00:00Z", sources: [{ from: "", hits: 3 }, { from: "/docs", hits: 1 }] },
            { path: "/typo", hits: 2, last: "2026-12-10T10:00:00Z", sources: [] },
          ],
        },
      }),
    );
    expect(tips).toEqual([
      { kind: "broken_page", path: "/old-pricing", hits: 34, from: { source: "google.com", hits: 20 }, last: "2026-12-11T10:00:00Z", impact: 34 },
      // The lead source is unknown (""), so no place is named.
      { kind: "broken_page", path: "/blog/x", hits: 4, from: null, last: "2026-12-10T10:00:00Z", impact: 4 },
    ]);
  });

  it("does not name a source that sent only half", () => {
    const [tip] = problemTips(report({ notFound: { hits: 10, pages: [{ path: "/a", hits: 10, last: "", sources: [{ from: "google.com", hits: 5 }, { from: "bing.com", hits: 5 }] }] } }));
    expect(tip).toMatchObject({ from: null });
  });

  it("needs rage clicks from 2 visitors and 3 bursts", () => {
    const tips = problemTips(
      report({
        rage: {
          bursts: 20,
          spots: [
            { path: "/pricing", target: 'button "Start"', bursts: 12, clicks: 60, visitors: 8 },
            { path: "/a", target: "img#hero", bursts: 6, clicks: 30, visitors: 1 },
            { path: "/b", target: "div", bursts: 2, clicks: 8, visitors: 2 },
          ],
        },
      }),
    );
    expect(tips.map((t) => t.kind === "rage_click" && t.path)).toEqual(["/pricing"]);
  });

  it("needs 10 form starts, 5 left and a quarter left", () => {
    const form = (form: string, started: number, left: number) => ({ path: "/signup", form, started, sent: started - left, left, stoppedAt: null });
    const tips = problemTips(report({ forms: { started: 0, left: 0, forms: [form("a", 40, 18), form("b", 9, 9), form("c", 40, 4), form("d", 40, 9)] } }));
    expect(tips.map((t) => t.kind === "form_left" && t.form)).toEqual(["a"]);
  });

  it("gives nothing without the add-on", () => {
    expect(problemTips(null)).toEqual([]);
  });
});

describe("speedTips", () => {
  it("keeps the worst metric of each page, with enough poor loads", () => {
    const tips = speedTips({
      lcp: [vital("/blog", 120, 46), vital("/fast", 200, 10), vital("/few", 19, 19), vital("", 100, 100)],
      inp: [vital("/blog", 100, 60), vital("/checkout", 40, 9)],
      cls: [vital("/blog", 100, 30)],
    });
    expect(tips).toEqual([{ kind: "slow_page", path: "/blog", metric: "inp", samples: 100, poor: 60, impact: 60 }]);
  });

  it("prefers the earlier metric on an equal share", () => {
    const [tip] = speedTips({ lcp: [vital("/a", 40, 10)], inp: [vital("/a", 80, 20)], cls: [] });
    expect(tip).toMatchObject({ metric: "lcp" });
  });
});

describe("landingTips", () => {
  const site = { sessions: 1000, bounces: 450 };

  it("finds a landing page that bounces far more than the rest", () => {
    const tips = landingTips({ site, pages: [{ path: "/pricing", stats: { sessions: 200, bounces: 150 } }, { path: "/", stats: { sessions: 500, bounces: 200 } }] });
    // Rest of /pricing: 800 sessions, 300 bounces (37.5%); 150 - 200 * 0.375 = 75 more bounces.
    expect(tips).toEqual([{ kind: "landing_bounce", path: "/pricing", page: { sessions: 200, bounces: 150 }, rest: { sessions: 800, bounces: 300 }, impact: 75 }]);
  });

  it("needs a 15 point gap even when it is significant", () => {
    // 54% against ~43.5%: significant on these counts, but only ~10 points.
    expect(landingTips({ site: { sessions: 10_000, bounces: 4400 }, pages: [{ path: "/a", stats: { sessions: 500, bounces: 270 } }] })).toEqual([]);
  });

  it("needs 50 sessions on the page", () => {
    expect(landingTips({ site, pages: [{ path: "/a", stats: { sessions: 49, bounces: 49 } }] })).toEqual([]);
  });

  it("ignores visits with no landing page", () => {
    expect(landingTips({ site, pages: [{ path: "", stats: { sessions: 200, bounces: 190 } }] })).toEqual([]);
  });
});

describe("deviceTips", () => {
  it("finds phones bouncing far more than computers", () => {
    const tips = deviceTips({ mobile: { sessions: 400, bounces: 272 }, desktop: { sessions: 600, bounces: 270 } });
    expect(tips).toEqual([
      { kind: "device_bounce", worse: "mobile", better: "desktop", worseStats: { sessions: 400, bounces: 272 }, betterStats: { sessions: 600, bounces: 270 }, impact: 272 - 400 * 0.45 },
    ]);
  });

  it("works the other way round too", () => {
    const [tip] = deviceTips({ mobile: { sessions: 400, bounces: 120 }, desktop: { sessions: 600, bounces: 360 } });
    expect(tip).toMatchObject({ worse: "desktop", better: "mobile" });
  });

  it("needs 100 sessions on each and a 10 point gap", () => {
    expect(deviceTips({ mobile: { sessions: 99, bounces: 90 }, desktop: { sessions: 600, bounces: 100 } })).toEqual([]);
    expect(deviceTips({ mobile: { sessions: 400, bounces: 200 }, desktop: { sessions: 600, bounces: 250 } })).toEqual([]);
  });
});

describe("funnelTips", () => {
  const funnel = { id: "f1", name: "Signup", steps: [{ name: "Pricing" }, { name: "Signup page" }, { name: "Signed up" }].map((s) => ({ ...s, kind: "page" as const, match: "/" })) };

  it("names the step that loses the biggest share", () => {
    expect(funnelTips([{ funnel, reached: [300, 40, 30] }])).toEqual([
      { kind: "funnel_leak", funnelId: "f1", funnel: "Signup", from: "Pricing", to: "Signup page", step: 1, reached: 300, went: 40, impact: 260 },
    ]);
  });

  it("skips steps under 20 visitors and drops under half", () => {
    // 300 -> 200 is a third; 200 -> 150 a quarter.
    expect(funnelTips([{ funnel, reached: [300, 200, 150] }])).toEqual([]);
    // 19 -> 1 has too few people to judge.
    expect(funnelTips([{ funnel, reached: [19, 1, 0] }])).toEqual([]);
  });

  it("takes the earlier step on a tie", () => {
    const [tip] = funnelTips([{ funnel, reached: [100, 40, 16] }]);
    expect(tip).toMatchObject({ step: 1 });
  });
});

describe("buyerTips", () => {
  const visits = [
    { key: "", visitors: 400, pageviews: 0 },
    { key: "google.com", visitors: 400, pageviews: 0 },
    { key: "reddit.com", visitors: 100, pageviews: 0 },
    { key: "bing.com", visitors: 100, pageviews: 0 },
  ];
  const buyer = (key: string, customers: number) => ({ key, customers, purchases: customers, revenueCents: customers * 1000 });

  it("finds a source with far more buyers than visitors", () => {
    const tips = buyerTips({ currency: "USD", allVisits: 1000, visits, bySource: [buyer("reddit.com", 8), buyer("google.com", 8), buyer("", 4)] });
    expect(tips).toEqual([
      { kind: "buyer_source", direction: "more", source: "reddit.com", buyers: 8, allBuyers: 20, visits: 100, allVisits: 1000, revenueCents: 8000, currency: "USD", impact: 6 },
    ]);
  });

  it("finds a big source that brings almost no buyers, given 20 buyers or more", () => {
    const tips = buyerTips({ currency: "USD", allVisits: 1000, visits, bySource: [buyer("reddit.com", 12), buyer("bing.com", 10), buyer("", 18)] });
    expect(tips).toContainEqual(expect.objectContaining({ direction: "fewer", source: "google.com", buyers: 0, allBuyers: 40 }));
  });

  it("needs 10 buyers", () => {
    expect(buyerTips({ currency: "USD", allVisits: 1000, visits, bySource: [buyer("reddit.com", 9)] })).toEqual([]);
  });

  it("never names direct visits", () => {
    const tips = buyerTips({ currency: "USD", allVisits: 1000, visits, bySource: [buyer("", 30)] });
    expect(tips.some((t) => t.kind === "buyer_source" && t.source === "")).toBe(false);
  });
});

describe("pickTips", () => {
  it("groups tips into sections, biggest first", () => {
    const pages = Array.from({ length: 7 }, (_, i) => ({ path: `/p${i}`, hits: 10 + i, last: "", sources: [] }));
    const sections = pickTips({ ...EMPTY, problems: report({ notFound: { hits: 0, pages } }), devices: { mobile: { sessions: 400, bounces: 272 }, desktop: { sessions: 600, bounces: 270 } } });
    expect(sections.map((s) => [s.section, s.tips.length])).toEqual([
      ["fix", 7],
      ["keep", 1],
    ]);
    expect(sections[0]!.tips.map((t) => (t as Extract<Tip, { kind: "broken_page" }>).path)).toEqual(["/p6", "/p5", "/p4", "/p3", "/p2", "/p1", "/p0"]);
  });

  it("gives nothing for a site with nothing to read", () => {
    expect(pickTips(EMPTY)).toEqual([]);
  });
});

describe("checksOf", () => {
  const seen = { problems: true, vitals: true };

  it("says what it could not judge, and why", () => {
    const checks = checksOf(EMPTY, [], new Set(["buyers"]), { problems: false, vitals: null });
    expect(Object.fromEntries(checks.map((c) => [c.area, `${c.state}:${c.why}`]))).toEqual({
      problems: "off:never_sent",
      speed: "clear:none_in_period",
      landing: "thin:few_sessions",
      devices: "thin:few_sessions",
      funnels: "off:no_funnels",
      buyers: "failed:error",
    });
  });

  it("marks areas that gave tips, and areas checked with nothing to fix", () => {
    const input: ImproveInput = {
      ...EMPTY,
      speed: { lcp: [vital("/a", 50, 2)], inp: [], cls: [] },
      landing: { site: { sessions: 1000, bounces: 400 }, pages: [{ path: "/", stats: { sessions: 300, bounces: 120 } }] },
      devices: { mobile: { sessions: 400, bounces: 272 }, desktop: { sessions: 600, bounces: 270 } },
      buyers: { currency: "USD", allVisits: 100, visits: [], bySource: [{ key: "", customers: 4, purchases: 4, revenueCents: 0 }] },
    };
    const tips = deviceTips(input.devices);
    const checks = checksOf(input, tips, new Set(), seen);
    expect(Object.fromEntries(checks.map((c) => [c.area, `${c.state}:${c.why}`]))).toEqual({
      problems: "clear:none_in_period",
      speed: "clear:checked",
      landing: "clear:checked",
      devices: "found:tips",
      funnels: "off:no_funnels",
      buyers: "thin:few_buyers",
    });
  });
});
