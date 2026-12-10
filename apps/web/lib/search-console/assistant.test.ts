import { describe, expect, it } from "vitest";
import { createAnalyticsReader } from "../mcp-core";
import type { DateRange } from "../range";
import { googleSearchReport } from "./assistant";
import { demoSearchAnalytics } from "./demo";
import { loadGoogleAiSummary } from "./load";
import { GoogleApiError, type SearchAnalytics } from "./types";

const now = () => new Date("2026-12-10T12:00:00Z");
const range = (start: string, end: string): DateRange => ({ preset: "custom", start: new Date(`${start}T00:00:00Z`), end: new Date(`${end}T00:00:00Z`), interval: "day", timeZone: "UTC" });
const week = range("2026-12-01", "2026-12-08");
const before = range("2026-11-24", "2026-12-01");
const demo = { kind: "ready" as const, source: demoSearchAnalytics(now), property: "sc-domain:example.com", demo: true };

describe("Google search for AI assistants", () => {
  it("gives the dashboard's figures, cut to the asked number of rows", async () => {
    const r = await googleSearchReport(demo, week, before, 3);
    if (r.status !== "connected") throw new Error(r.status);
    expect(r.property).toBe("sc-domain:example.com");
    expect(r.days).toEqual({ start: "2026-12-01", end: "2026-12-07" });
    expect(r.queries).toHaveLength(3);
    expect(r.countries[0]?.key).toBe("US");
    expect(r.ai?.totals.position).toBeNull();
    expect(r.ai!.totals.impressions).toBeLessThan(r.totals.impressions);
  });

  it("names the missing step instead of figures", async () => {
    expect(await googleSearchReport({ kind: "not_connected" }, week, before, 5)).toEqual({ status: "not_connected" });
    expect(await googleSearchReport({ kind: "pick" }, week, before, 5)).toEqual({ status: "choose_property" });
    expect(await googleSearchReport({ kind: "broken", reason: "x" }, week, before, 5)).toEqual({ status: "needs_reconnecting" });
    expect(await googleSearchReport({ kind: "unavailable" }, week, before, 5)).toEqual({ status: "not_available" });
  });

  it("reads access Google removed mid-read as needing a reconnect, and passes other failures on", async () => {
    const failing = (e: Error): SearchAnalytics => ({ query: () => Promise.reject(e) });
    expect(await googleSearchReport({ ...demo, source: failing(new GoogleApiError("gone", "revoked", 400)) }, week, before, 5)).toEqual({ status: "needs_reconnecting" });
    await expect(googleSearchReport({ ...demo, source: failing(new Error("down")) }, week, before, 5)).rejects.toThrow("down");
  });

  it("is not available through MCP where Google is not set up", async () => {
    const reader = createAnalyticsReader({ stats: {} as never, goals: { list: async () => [] }, funnels: { list: async () => [] }, notes: { list: async () => [] }, now });
    expect(await reader.googleSearch("s1", { preset: "7d" }, 5)).toEqual({ status: "not_available" });
  });

  it("reads each site's own connection through MCP, in the site's period", async () => {
    const asked: string[] = [];
    const reader = createAnalyticsReader({
      stats: {} as never,
      goals: { list: async () => [] },
      funnels: { list: async () => [] },
      notes: { list: async () => [] },
      searchConsole: async (id) => (asked.push(id), demo),
      now,
    });
    const r = await reader.googleSearch("s1", { from: "2026-12-01", to: "2026-12-07" }, 2);
    expect(asked).toEqual(["s1"]);
    expect(r).toMatchObject({ status: "connected", days: { start: "2026-12-01", end: "2026-12-07" }, previousDays: { start: "2026-11-24", end: "2026-11-30" } });
  });
});

describe("Google's AI answers in brief", () => {
  it("sums AI answers for both periods next to all of Google", async () => {
    const s = await loadGoogleAiSummary(demoSearchAnalytics(now), week, before);
    expect(s?.days).toEqual({ start: "2026-12-01", end: "2026-12-07" });
    expect(s!.ai.impressions).toBeGreaterThan(0);
    expect(s!.ai.impressions).toBeLessThan(s!.all.impressions);
    expect(s!.previousAi.impressions).toBeGreaterThan(0);
    expect(s!.partial).toBe(false);
  });

  it("asks nothing for a period before Google had AI numbers, and counts from its first day otherwise", async () => {
    const asked: string[] = [];
    const source: SearchAnalytics = { query: async (q) => (asked.push(`${q.scope}:${q.startDate}`), { rows: [], firstIncompleteDate: null }) };
    expect(await loadGoogleAiSummary(source, range("2026-04-01", "2026-05-01"), range("2026-03-01", "2026-04-01"))).toBeNull();
    expect(asked).toEqual([]);
    const s = await loadGoogleAiSummary(source, range("2026-05-01", "2026-06-01"), range("2026-04-01", "2026-05-01"));
    expect(s?.partial).toBe(true);
    expect(asked.sort()).toEqual(["generativeAi:2026-05-18", "overall:2026-05-01"]);
  });
});
