import { describe, expect, it } from "vitest";
import type { Goal } from "../goals/types";
import { resolveRange } from "../range";
import { demoEvents } from "../stats/demo";
import { MemoryStats } from "../stats/memory";
import { loadPageLandingMoney } from "../revenue/landing";
import { completedByPage, loadPageReport, parseSourceView, shareChange, shareOf } from "./report";

const now = new Date("2026-12-04T15:30:00Z");
const goal = (id: string, kind: Goal["kind"], match: string): Goal => ({ id, siteId: "demo", name: id, kind, match, createdAt: now });

describe("loadPageReport", () => {
  const store = new MemoryStats(demoEvents("demo", now));
  const range = resolveRange({ range: "30d" }, now);

  it("matches the overview filtered by the page, and adds its flow, goals and purchases", async () => {
    const goals = [goal("signup", "event", "signup"), goal("pricing", "page", "/pricing"), goal("docs", "page", "/docs/**")];
    const report = await loadPageReport(store, "demo", range, "/pricing", { goals, now });
    expect(report.summary).toEqual(await store.summary("demo", range, [{ dimension: "page", value: "/pricing" }]));
    expect(report.summary.pageviews).toBeGreaterThan(0);
    expect(report.flow.total).toBeGreaterThan(0);
    expect(report.flow.previous.length).toBeGreaterThan(0);
    expect(report.sources.length).toBeGreaterThan(0);
    // The page goal this page completes by itself is left out; the rest are ranked by visits.
    expect(report.goals.map((g) => g.goal.id).sort()).toEqual(["docs", "signup"]);
    expect(report.goals[0]!.reached).toBeGreaterThanOrEqual(report.goals[1]!.reached);
    expect(report.goals[0]!.rate).toBe(report.goals[0]!.reached / report.summary.visitors);
    expect(report.purchases?.currency).toBe("USD");
    expect(report.landing).toEqual(await loadPageLandingMoney(store, "demo", range, "/pricing", "USD"));
  });

  it("groups sources by channel when asked, and has nothing for a page nobody saw", async () => {
    const report = await loadPageReport(store, "demo", range, "/nowhere", { sourceView: "channel", now });
    expect(report.summary).toEqual({ pageviews: 0, visitors: 0 });
    expect(report.flow.total).toBe(0);
    expect(report.sources).toEqual([]);
    expect(report.scroll).toBeNull();
    expect(report.goals).toEqual([]);
  });
});

describe("page report helpers", () => {
  it("knows which goals the page completes by itself", () => {
    expect(completedByPage(goal("a", "page", "/blog/**"), "/blog/post")).toBe(true);
    expect(completedByPage(goal("a", "page", "/blog/**"), "/pricing")).toBe(false);
    expect(completedByPage(goal("a", "event", "/pricing"), "/pricing")).toBe(false);
  });

  it("works out shares and their change", () => {
    expect(shareOf(1, 4)).toBe(0.25);
    expect(shareOf(1, 0)).toBeNull();
    expect(shareChange(0.5, 0.25)).toBe(100);
    expect(shareChange(null, 0.25)).toBeNull();
    expect(parseSourceView("channel")).toBe("channel");
    expect(parseSourceView("x")).toBe("source");
  });
});
