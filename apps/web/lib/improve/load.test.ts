import { describe, expect, it, vi } from "vitest";
import type { Funnel } from "../funnels/types";
import { DEMO_FUNNELS } from "../funnels/demo";
import { resolveRange, type DateRange } from "../range";
import { demoEvents } from "../stats/demo";
import { MemoryStats } from "../stats/memory";
import { NO_REVENUE } from "../revenue/types";
import { loadImprove, type ImproveDeps, type ImproveStats } from "./load";

const NOW = new Date("2026-12-12T04:00:00Z");
const range: DateRange = resolveRange({ range: "30d" }, NOW, "UTC");

function fakeStats(over: Partial<ImproveStats> = {}): ImproveStats {
  const none = { sessions: 0, bounces: 0, medianDurationSeconds: null };
  return {
    summary: async () => ({ visitors: 0, pageviews: 0 }),
    series: async () => [],
    breakdown: async () => [],
    engagement: async () => none,
    funnel: async (_s, _r, steps) => ({ reached: steps.map(() => 0), avgCompletionMs: null }),
    vitalsSummary: async () => {
      throw new Error("not used");
    },
    vitalsSeries: async () => [],
    vitalsBreakdown: async () => [],
    problemGroups: async () => [],
    revenueSummary: async () => NO_REVENUE,
    attribution: async () => [],
    ...over,
  };
}

const deps = (stats: ImproveStats, over: Partial<ImproveDeps> = {}): ImproveDeps => ({ stats, funnels: async () => [], lastSeen: async () => null, ...over });

describe("loadImprove on the demo data", () => {
  const SITE = "demo";
  const stats = new MemoryStats(demoEvents(SITE, NOW));
  const funnels: Funnel[] = DEMO_FUNNELS.map((f, i) => ({ ...f, id: `f${i}`, siteId: SITE, windowDays: 1, createdAt: NOW }));

  it("reads every area, and its numbers are the overview's own for the same filter", async () => {
    const result = await loadImprove(deps(stats, { funnels: async () => funnels }), SITE, range);
    expect(result.checks.filter((c) => c.state === "failed")).toEqual([]);
    expect(result.visitors).toBe((await stats.summary(SITE, range)).visitors);

    for (const tip of result.sections.flatMap((s) => s.tips)) {
      if (tip.kind === "landing_bounce") {
        const page = await stats.engagement(SITE, range, [{ dimension: "entry_page", value: tip.path }]);
        const rest = await stats.engagement(SITE, range, [{ dimension: "entry_page", op: "is_not", value: tip.path }]);
        expect(tip.page).toEqual({ sessions: page.sessions, bounces: page.bounces });
        expect(tip.rest).toEqual({ sessions: rest.sessions, bounces: rest.bounces });
      }
      if (tip.kind === "device_bounce") {
        const worse = await stats.engagement(SITE, range, [{ dimension: "device", value: tip.worse }]);
        expect(tip.worseStats).toEqual({ sessions: worse.sessions, bounces: worse.bounces });
      }
      if (tip.kind === "funnel_leak") {
        const f = funnels.find((x) => x.id === tip.funnelId)!;
        const { reached } = await stats.funnel(SITE, range, f.steps, f.windowDays);
        expect([tip.reached, tip.went]).toEqual([reached[tip.step - 1], reached[tip.step]]);
      }
    }
  });

  it("splits every session into a landing page's visits and the rest", async () => {
    // What the landing rule's "anywhere else" relies on: all sessions = sessions of visits starting on the page
    // + sessions of visits starting elsewhere.
    const site = await stats.engagement(SITE, range);
    for (const { key } of await stats.breakdown(SITE, range, "entry_page", 8)) {
      const page = await stats.engagement(SITE, range, [{ dimension: "entry_page", value: key }]);
      const rest = await stats.engagement(SITE, range, [{ dimension: "entry_page", op: "is_not", value: key }]);
      expect([page.sessions + rest.sessions, page.bounces + rest.bounces]).toEqual([site.sessions, site.bounces]);
    }
  });
});

describe("loadImprove", () => {
  it("marks an area that fails as not checked and still gives the others", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const stats = fakeStats({
      vitalsBreakdown: async () => {
        throw new Error("down");
      },
      engagement: async (_s, _r, filters = []) => {
        const device = filters.find((f) => f.dimension === "device")?.value;
        if (device === "mobile") return { sessions: 400, bounces: 272, medianDurationSeconds: null };
        if (device === "desktop") return { sessions: 600, bounces: 270, medianDurationSeconds: null };
        return { sessions: 1000, bounces: 542, medianDurationSeconds: null };
      },
    });
    const result = await loadImprove(deps(stats), "s", range);
    expect(result.checks.find((c) => c.area === "speed")).toMatchObject({ state: "failed" });
    expect(result.sections.flatMap((s) => s.tips.map((t) => t.kind))).toEqual(["device_bounce"]);
    error.mockRestore();
  });

  it("asks whether an add-on ever sent data only when its area is empty", async () => {
    const lastSeen = vi.fn<ImproveDeps["lastSeen"]>(async () => null);
    await loadImprove(deps(fakeStats(), { lastSeen }), "s", range);
    expect(lastSeen.mock.calls.map((c) => c[0]).sort()).toEqual(["problem", "vitals"]);

    lastSeen.mockClear();
    const busy = fakeStats({
      problemGroups: async () => [{ name: "lb:not_found", path: "/x", key: "", detail: "", count: 1, visitors: 1, clicks: 0, last: "2026-12-11T00:00:00Z" }],
      vitalsBreakdown: async () => [{ key: "/", samples: 5, p75: 1000, good: 5, needs: 0, poor: 0 }],
    });
    await loadImprove(deps(busy, { lastSeen }), "s", range);
    expect(lastSeen).not.toHaveBeenCalled();
  });

  it("tells a never-installed add-on from a quiet one", async () => {
    const never = await loadImprove(deps(fakeStats(), { lastSeen: async () => null }), "s", range);
    expect(never.checks.find((c) => c.area === "problems")).toMatchObject({ state: "off", why: "never_sent" });
    const quiet = await loadImprove(deps(fakeStats(), { lastSeen: async () => new Date("2026-11-01T00:00:00Z") }), "s", range);
    expect(quiet.checks.find((c) => c.area === "problems")).toMatchObject({ state: "clear", why: "none_in_period" });
    const unknown = await loadImprove(deps(fakeStats(), { lastSeen: async () => undefined }), "s", range);
    expect(unknown.checks.find((c) => c.area === "speed")).toMatchObject({ state: "clear", why: "none_in_period" });
  });

  it("refuses buyer shares when the source list may be cut", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const stats = fakeStats({
      revenueSummary: async () => ({ ...NO_REVENUE, currency: "USD" }),
      attribution: async (_s, _r, _by, _c, limit) => Array.from({ length: limit }, (_, i) => ({ key: `s${i}.com`, revenueCents: 100, purchases: 1, customers: 1 })),
    });
    const result = await loadImprove(deps(stats), "s", range);
    expect(result.checks.find((c) => c.area === "buyers")).toMatchObject({ state: "failed" });
    error.mockRestore();
  });

  it("tests only the busiest named landing pages", async () => {
    const engagement = vi.fn<ImproveStats["engagement"]>(async () => ({ sessions: 0, bounces: 0, medianDurationSeconds: null }));
    const stats = fakeStats({
      engagement,
      breakdown: async (_s, _r, dimension, limit) =>
        dimension === "entry_page" ? [{ key: "", visitors: 99, pageviews: 99 }, ...Array.from({ length: limit }, (_, i) => ({ key: `/p${i}`, visitors: 50 - i, pageviews: 50 }))].slice(0, limit) : [],
    });
    await loadImprove(deps(stats), "s", range);
    const pages = engagement.mock.calls.map((c) => c[2]?.find((f) => f.dimension === "entry_page")?.value).filter(Boolean);
    expect(pages).toEqual(["/p0", "/p1", "/p2", "/p3", "/p4", "/p5", "/p6", "/p7"]);
  });
});
