import { describe, expect, it } from "vitest";
import type { AccountView } from "./accounts";
import { DemoAdminTraffic } from "./demo-traffic";
import type { SiteTraffic } from "./traffic";
import type { SiteRecord } from "./types";
import {
  busiestSites,
  dailySeries,
  eventsBetween,
  monthElapsed,
  onPace,
  planUse,
  sitesCountingToday,
  sitesWithoutData,
  usageSummary,
  usageWindow,
} from "./usage";

const NOW = new Date("2026-12-13T09:00:00Z");
const DAY = 86_400_000;
const at = (d: number) => new Date(NOW.getTime() + d * DAY);

const site = (id: string, createdDaysAgo: number): SiteRecord => ({
  id,
  domain: `${id}.dev`,
  name: id,
  mode: "private",
  createdAt: at(-createdDaysAgo),
  workspaceId: `w_${id}`,
  workspaceName: `W ${id}`,
  owner: { id: `u_${id}`, email: `${id}@x.com` },
});
const sites = [site("a", 40), site("b", 20), site("c", 3), site("d", 1)];
const traffic: SiteTraffic[] = [
  { siteId: "b", events: 500, visitors: 120, lastEventAt: at(-0.1) },
  { siteId: "a", events: 2000, visitors: 400, lastEventAt: at(-2) },
  { siteId: "gone", events: 9000, visitors: 1, lastEventAt: at(-0.1) },
];

const account = (id: string, p: Partial<AccountView>): AccountView => ({
  id,
  email: `${id}@x.com`,
  name: null,
  joinedAt: at(-30).toISOString(),
  confirmed: true,
  lastSignInAt: null,
  workspaceName: id,
  role: "owner",
  workspaceCount: 1,
  siteDomains: [],
  siteCount: 0,
  plan: { kind: "paying", label: "Paying", detail: "" },
  eventsThisMonth: 0,
  eventsLimit: 1_000_000,
  ...p,
});

describe("admin usage", () => {
  it("reads whole UTC days ending today, and as many before", () => {
    const w = usageWindow(NOW, 30);
    expect(w.to.toISOString()).toBe("2026-12-14T00:00:00.000Z");
    expect(w.split.toISOString()).toBe("2026-11-14T00:00:00.000Z");
    expect(w.from.toISOString()).toBe("2026-10-15T00:00:00.000Z");
  });

  it("projects the month from the pace so far, but not in its first day", () => {
    expect(monthElapsed(NOW)).toBeCloseTo(12.375 / 31, 6);
    expect(onPace(1000, NOW)).toBe(2505);
    expect(onPace(1000, new Date("2026-12-01T05:00:00Z"))).toBe(1000);
    expect(onPace(0, NOW)).toBe(0);
  });

  it("fills a day series with zeros, today last", () => {
    const s = dailySeries([{ day: "2026-12-12", events: 7 }, { day: "2026-12-01", events: 99 }], 3, NOW);
    expect(s).toEqual([
      { t: "2026-12-11T00:00:00.000Z", count: 0 },
      { t: "2026-12-12T00:00:00.000Z", count: 7 },
      { t: "2026-12-13T00:00:00.000Z", count: 0 },
    ]);
    expect(eventsBetween([{ day: "2026-12-12", events: 7 }, { day: "2026-12-01", events: 99 }], new Date("2026-12-02"), new Date("2026-12-13"))).toBe(7);
  });

  it("ranks the busiest known sites with bars against the top one", () => {
    const rows = busiestSites(traffic, sites, 10);
    expect(rows.map((r) => [r.site.id, r.events, r.barPercent])).toEqual([
      ["a", 2000, 100],
      ["b", 500, 25],
    ]);
    expect(busiestSites(traffic, sites, 1)).toHaveLength(1);
  });

  it("lists sites with nothing counted, newest first, and counts sites live today", () => {
    expect(sitesWithoutData(traffic, sites).map((s) => s.id)).toEqual(["d", "c"]);
    expect(sitesCountingToday(traffic, NOW)).toBe(2); // b and the deleted one; a was 2 days ago
  });

  it("ranks workspaces by where the month is heading, once per workspace", () => {
    const rows = planUse(
      [
        account("half", { eventsThisMonth: 500_000 }),
        account("over", { eventsThisMonth: 1_200_000 }),
        account("light", { eventsThisMonth: 10_000 }),
        account("member", { role: "viewer", eventsThisMonth: 900_000 }),
        account("noplan", { eventsLimit: null, eventsThisMonth: 900_000 }),
      ],
      NOW,
    );
    expect(rows.map((r) => r.account.id)).toEqual(["over", "half", "light"]);
    expect(rows[1]!.share).toBe(0.5);
    expect(rows[1]!.paceShare).toBeCloseTo(1.2526, 3);
  });

  it("sums up the page, leaving out traffic of deleted sites", () => {
    const plans = planUse([account("near", { eventsThisMonth: 400_000 }), account("over", { eventsThisMonth: 1_000_000 })], NOW);
    const sum = usageSummary({
      days: [
        { day: "2026-12-13", events: 100 },
        { day: "2026-12-01", events: 300 },
        { day: "2026-11-20", events: 600 },
        { day: "2026-11-01", events: 500 },
      ],
      traffic,
      sites,
      plans,
      now: NOW,
    });
    expect(sum).toEqual({
      events: 1000,
      eventsChange: 100,
      visitors: 520,
      monthSoFar: 400,
      monthOnPace: 1002,
      sites: 4,
      sitesThisWeek: 2,
      countingToday: 1,
      waiting: 2,
      nearLimit: 1,
      overLimit: 1,
    });
  });

  it("makes up steady demo traffic for the sites it is given", async () => {
    const demo = new DemoAdminTraffic(sites.map((s) => s.id));
    const w = usageWindow(NOW);
    const a = await demo.bySite(w.split, w.to);
    expect(await demo.bySite(w.split, w.to)).toEqual(a);
    expect(a.every((t) => sites.some((s) => s.id === t.siteId) && t.events > 0)).toBe(true);
    const days = await demo.byDay(w.from, w.to);
    expect(days).toHaveLength(60);
    expect(days.at(-1)!.day).toBe("2026-12-13");
  });
});
