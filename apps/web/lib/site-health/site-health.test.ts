import { readFileSync } from "node:fs";
import { createMemoryMailer } from "@logbeam/mailer";
import { createMemorySiteSignalStore, type SiteSignal, type SiteSignalRecord } from "@logbeam/sites";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { MemoryActivity, type ActivityEvent } from "./activity";
import { DAY, assessSite, canTellIfStopped, currentRefusals, expectedVisits, maxExpectedVisits, quietDay, tagNeedsIds } from "./assess";
import { createHealthDelivery, healthEmail } from "./deliver";
import { createMemoryIncidentStore, createPostgresIncidentStore } from "./incidents";
import { createHealthMonitor, type HealthNotice, type HealthSite } from "./monitor";
import { chooseNotice, noticeHiddenOn } from "./notice";
import { formatTime, problemText, refusalText, tagIdsText } from "./text";
import type { HealthProblem, IncidentStore, SiteActivity } from "./types";

const MIN = 60_000;
const HOUR = 60 * MIN;
const NOW = new Date("2026-12-09T16:00:00Z");
const ago = (ms: number) => new Date(NOW.getTime() - ms);

/** Seven days of `perHour` page views an hour, up to `to`. */
const week = (site: string, perHour: number, to: Date) => steady(site, perHour, new Date(to.getTime() - 7 * DAY), to);

/** `perHour` page views every hour from `from` to `to` (evenly spread), for one site. */
function steady(site: string, perHour: number, from: Date, to: Date): ActivityEvent[] {
  const out: ActivityEvent[] = [];
  const step = HOUR / perHour;
  for (let t = from.getTime(); t < to.getTime(); t += step) out.push({ site_id: site, ts: new Date(t).toISOString(), type: "pageview" });
  return out;
}

function signal(signal: SiteSignal, firstSeen: Date, lastSeen: Date, detail = "", siteId = "s1"): SiteSignalRecord {
  return { siteId, signal, detail, firstSeenAt: firstSeen, lastSeenAt: lastSeen, seen: 3 };
}

async function activityOf(src: MemoryActivity, siteId = "s1"): Promise<SiteActivity> {
  const a = (await src.recent(ago(8 * DAY), NOW)).find((x) => x.siteId === siteId);
  if (!a) throw new Error("no activity");
  return a;
}

describe("MemoryActivity", () => {
  const src = MemoryActivity.of([
    { site_id: "s1", ts: "2026-12-08T10:00:00.000Z", type: "pageview" },
    { site_id: "s1", ts: "2026-12-09T10:30:00.000Z", type: "event" },
    { site_id: "s1", ts: "2026-12-09T11:00:00.000Z", type: "identify" },
    { site_id: "s1", ts: "2026-12-09T11:00:00.000Z", type: "vitals" },
    { site_id: "s2", ts: "2026-12-01T00:00:00.000Z", type: "pageview" },
  ]);
  it("finds each site's first and last counted visit in the window, ignoring bookkeeping and add-ons", async () => {
    expect(await src.recent(ago(2 * DAY), NOW)).toEqual([
      { siteId: "s1", firstAt: new Date("2026-12-08T10:00:00.000Z"), lastAt: new Date("2026-12-09T10:30:00.000Z"), events: 2 },
    ]);
  });
  it("counts visits on each earlier day in the same clock span, most recent day first", async () => {
    // 10:00-11:00 on Dec 9 against Dec 8 and Dec 7: the 10:00 visit on Dec 8; Dec 9's own visit is not before `start`.
    expect(await src.visitsByDay("s1", new Date("2026-12-09T10:00:00Z"), HOUR, 2)).toEqual([1, 0]);
    expect(await src.visitsByDay("s1", new Date("2026-12-09T10:01:00Z"), HOUR, 1)).toEqual([0]);
    // A whole day gives daily totals.
    expect(await src.visitsByDay("s1", new Date("2026-12-09T10:00:00Z"), DAY, 1)).toEqual([1]);
  });
  it("counts one person reading many pages as one visit, and an event with no session as its own", async () => {
    const one = MemoryActivity.of([
      ...Array.from({ length: 12 }, (_, i) => ({ site_id: "s1", ts: `2026-12-08T10:0${i % 10}:00.000Z`, type: "pageview", session_id: "sess-a" })),
      { site_id: "s1", ts: "2026-12-08T10:20:00.000Z", type: "event", session_id: "sess-b" },
      { site_id: "s1", ts: "2026-12-08T10:30:00.000Z", type: "event" },
      { site_id: "s1", ts: "2026-12-08T10:31:00.000Z", type: "event", session_id: "" },
    ]);
    expect(await one.visitsByDay("s1", new Date("2026-12-09T10:00:00Z"), HOUR, 1)).toEqual([4]);
  });
});

describe("quietDay", () => {
  it("takes the second-quietest day, so one odd day does not lower the bar but a quiet weekend does", () => {
    expect(quietDay([])).toBe(0);
    expect(quietDay([7])).toBe(7);
    expect(quietDay([30, 0, 28, 31])).toBe(28);
    expect(quietDay([30, 30, 30, 30, 30, 3, 2])).toBe(3);
  });
});

describe("expectedVisits", () => {
  it("uses the same hours of earlier days, so a site quiet at night is not missed at night", async () => {
    // A week of 30 visits an hour from 08:00 to 20:00 UTC, none at night.
    const events: ActivityEvent[] = [];
    for (let d = 7; d >= 1; d--) {
      const day = new Date(Date.UTC(2026, 11, 9 - d));
      events.push(...steady("s1", 30, new Date(day.getTime() + 8 * HOUR), new Date(day.getTime() + 20 * HOUR)));
    }
    const src = MemoryActivity.of(events);
    const a = await activityOf(src);
    const night = new Date("2026-12-09T03:00:00Z");
    // Only the last two minutes before 20:00 overlap the busy hours: about one visit.
    expect(await expectedVisits(src, a, a.lastAt, night)).toBeLessThanOrEqual(1);
    // The next afternoon: about 30 an hour were due.
    const afternoon = new Date("2026-12-09T14:00:00Z");
    const busy = { ...a, lastAt: new Date("2026-12-09T12:00:00Z") };
    expect(await expectedVisits(src, busy, busy.lastAt, afternoon)).toBeCloseTo(60, 0);
  });

  it("uses the rate so far for a site under a day old", async () => {
    const src = MemoryActivity.of(steady("s1", 25, ago(6 * HOUR), ago(2 * HOUR)));
    const a = await activityOf(src);
    expect(await expectedVisits(src, a, a.lastAt, NOW)).toBeCloseTo(50, -1);
  });

  it("uses the daily average for a silence of a day or more", async () => {
    const src = MemoryActivity.of(steady("s1", 1, ago(5 * DAY), ago(2 * DAY)));
    const a = await activityOf(src);
    expect(await expectedVisits(src, a, a.lastAt, NOW)).toBeCloseTo(48, -1);
  });

  it("never exceeds the cheap upper bound the job filters with", async () => {
    const src = MemoryActivity.of(steady("s1", 3, ago(3 * DAY), ago(2 * HOUR)));
    const a = await activityOf(src);
    for (const now of [ago(HOUR), NOW, new Date(NOW.getTime() + DAY)]) {
      expect(await expectedVisits(src, a, a.lastAt, now)).toBeLessThanOrEqual(maxExpectedVisits(a, a.lastAt, now) + 1e-9);
    }
  });
});

describe("assessSite", () => {
  const busy = () => MemoryActivity.of(week("s1", 25, ago(90 * MIN)));

  it("is fine while visits keep coming", async () => {
    const src = MemoryActivity.of(week("s1", 25, ago(MIN)));
    expect(await assessSite(src, await activityOf(src), [], NOW)).toBeNull();
  });

  it("calls a busy site stopped after an hour of silence", async () => {
    const src = busy();
    const a = await activityOf(src);
    const p = await assessSite(src, a, [], NOW);
    expect(p).toMatchObject({ kind: "stopped", lastEventAt: a.lastAt });
    expect(p?.kind === "stopped" && p.usualPerHour).toBeCloseTo(25, 0);
  });

  it("waits an hour before calling it stopped", async () => {
    const src = MemoryActivity.of(week("s1", 25, ago(50 * MIN)));
    expect(await assessSite(src, await activityOf(src), [], NOW)).toBeNull();
  });

  it("does not call a small site stopped for a quiet hour", async () => {
    const src = MemoryActivity.of(week("s1", 2, ago(2 * HOUR)));
    expect(await assessSite(src, await activityOf(src), [], NOW)).toBeNull();
  });

  it("never calls a just-added site stopped after its owner tried the tag", async () => {
    // Thirty page views in ten minutes (the owner clicking around), then nobody for the rest of the day.
    const src = MemoryActivity.of(steady("s1", 180, ago(10 * HOUR), ago(10 * HOUR - 10 * MIN)));
    expect(await assessSite(src, await activityOf(src), [], NOW)).toBeNull();
  });

  it("never calls a site stopped before it has three days of visits to compare with", async () => {
    const src = MemoryActivity.of(steady("s1", 25, ago(2 * DAY), ago(2 * HOUR)));
    expect(await assessSite(src, await activityOf(src), [], NOW)).toBeNull();
    const older = MemoryActivity.of(steady("s1", 25, ago(3 * DAY + 3 * HOUR), ago(2 * HOUR)));
    expect(await assessSite(older, await activityOf(older), [], NOW)).toMatchObject({ kind: "stopped" });
  });

  it("does not hold a quiet site to the traffic of one launch day", async () => {
    // Six days of a visit every two hours, and one day of 200 an hour (a launch post); then three quiet hours.
    const src = MemoryActivity.of([...week("s1", 0.5, ago(3 * HOUR)), ...steady("s1", 200, ago(4 * DAY), ago(3 * DAY))]);
    expect(await assessSite(src, await activityOf(src), [], NOW)).toBeNull();
  });

  it("counts visits, not page views: one reader of many pages an hour is a small site", async () => {
    // Every hour for a week, one person reads 15 pages: 15 page views but one visit an hour.
    const events: ActivityEvent[] = steady("s1", 15, ago(7 * DAY), ago(2 * HOUR)).map((e) => ({ ...e, session_id: `s-${e.ts.slice(0, 13)}` }));
    const src = MemoryActivity.of(events);
    expect(await assessSite(src, await activityOf(src), [], NOW)).toBeNull();
  });

  it("does not call a weekday site stopped on a quiet weekend", async () => {
    // Sunday Dec 6 (NOW is a Wednesday): 20 visits an hour on weekdays, 2 an hour on weekends, silent since 12:30.
    const sunday = new Date("2026-12-06T16:00:00Z");
    const events = [
      ...steady("s1", 2, new Date("2026-11-28T00:00:00Z"), new Date("2026-11-30T00:00:00Z")),
      ...steady("s1", 20, new Date("2026-11-30T00:00:00Z"), new Date("2026-12-05T00:00:00Z")),
      ...steady("s1", 2, new Date("2026-12-05T00:00:00Z"), new Date("2026-12-06T12:30:01Z")),
    ];
    const src = MemoryActivity.of(events);
    const a = (await src.recent(new Date(sunday.getTime() - 8 * DAY), sunday))[0]!;
    expect(await assessSite(src, a, [], sunday)).toBeNull();
  });

  it("names refusals that began when counting stopped, before the hour is up", async () => {
    const src = MemoryActivity.of(steady("s1", 25, ago(6 * HOUR), ago(20 * MIN)));
    const a = await activityOf(src);
    const refusals = [signal("origin_not_allowed", ago(19 * MIN), ago(2 * MIN), "https://www.one.com")];
    expect(await assessSite(src, a, refusals, NOW)).toEqual({ kind: "refused", reason: "origin_not_allowed", detail: "https://www.one.com", lastEventAt: a.lastAt });
  });

  it("ignores refusals that have gone on for days while the site counted (localhost, proxies)", async () => {
    const src = MemoryActivity.of(steady("s1", 25, ago(6 * HOUR), ago(20 * MIN)));
    const a = await activityOf(src);
    expect(await assessSite(src, a, [signal("origin_not_allowed", ago(3 * DAY), ago(2 * MIN), "http://localhost:3000")], NOW)).toBeNull();
  });

  it("ignores old refusals and refusals from before the last counted visit", async () => {
    const src = MemoryActivity.of(steady("s1", 25, ago(6 * HOUR), ago(20 * MIN)));
    const a = await activityOf(src);
    expect(await assessSite(src, a, [signal("invalid_batch", ago(19 * MIN), ago(65 * MIN))], NOW)).toBeNull();
    expect(await assessSite(src, a, [signal("invalid_batch", ago(30 * MIN), ago(25 * MIN))], NOW)).toBeNull();
  });
});

describe("canTellIfStopped", () => {
  const act = (firstAt: Date, lastAt: Date): SiteActivity => ({ siteId: "s1", firstAt, lastAt, events: 100 });
  it("can tell for a site with days of history, or one whose whole history is in view", () => {
    expect(canTellIfStopped(act(ago(7 * DAY), ago(2 * HOUR)), NOW)).toBe(true);
    expect(canTellIfStopped(act(ago(10 * HOUR), ago(9 * HOUR)), NOW)).toBe(true);
  });
  it("cannot for a site gone quiet so long that its history before the silence is out of view", () => {
    expect(canTellIfStopped(act(ago(8 * DAY - HOUR), ago(6 * DAY)), NOW)).toBe(false);
  });
});

describe("currentRefusals and tagNeedsIds", () => {
  it("keeps only refusals from the last hour, after the last counted visit, newest first", () => {
    const list = [
      signal("invalid_json", ago(2 * HOUR), ago(30 * MIN)),
      signal("origin_not_allowed", ago(2 * HOUR), ago(5 * MIN)),
      signal("ids_missing", ago(2 * HOUR), ago(MIN)),
      signal("invalid_batch", ago(2 * HOUR), ago(2 * HOUR)),
    ];
    expect(currentRefusals(list, null, NOW).map((s) => s.signal)).toEqual(["origin_not_allowed", "invalid_json"]);
    expect(currentRefusals(list, ago(10 * MIN), NOW).map((s) => s.signal)).toEqual(["origin_not_allowed"]);
  });

  it("never tells the owner about their own machine (localhost, private network)", () => {
    const list = [
      signal("origin_not_allowed", ago(2 * HOUR), ago(MIN), "http://localhost:3247"),
      signal("origin_not_allowed", ago(2 * HOUR), ago(2 * MIN), "http://192.168.1.20:3000"),
      signal("origin_not_allowed", ago(2 * HOUR), ago(3 * MIN), "https://www.one.com"),
    ];
    expect(currentRefusals(list, null, NOW).map((s) => s.detail)).toEqual(["https://www.one.com"]);
    expect(currentRefusals(list.slice(0, 2), null, NOW)).toEqual([]);
  });

  it("flags a Product mode tag without ids until ids arrive", () => {
    expect(tagNeedsIds("product", [signal("ids_missing", ago(DAY), ago(HOUR))], NOW)).toBe(true);
    expect(tagNeedsIds("private", [signal("ids_missing", ago(DAY), ago(HOUR))], NOW)).toBe(false);
    expect(tagNeedsIds("product", [signal("ids_missing", ago(DAY), ago(HOUR)), signal("ids_present", ago(HOUR), ago(MIN))], NOW)).toBe(false);
    expect(tagNeedsIds("product", [signal("ids_missing", ago(DAY), ago(MIN)), signal("ids_present", ago(DAY), ago(HOUR))], NOW)).toBe(true);
    expect(tagNeedsIds("product", [signal("ids_missing", ago(9 * DAY), ago(8 * DAY))], NOW)).toBe(false);
    expect(tagNeedsIds("product", [], NOW)).toBe(false);
  });
});

describe("text", () => {
  const site = { id: "s1", domain: "nexus-ui.com", timezone: "Asia/Kolkata" };
  it("formats times in the site's time zone", () => {
    expect(formatTime(new Date("2026-12-09T09:42:00Z"), "Asia/Kolkata")).toBe("Dec 9, 3:12 PM");
    expect(formatTime(new Date("2026-12-09T09:42:00Z"), "Not/AZone")).toBe("Dec 9, 9:42 AM");
  });
  it("says a stopped site plainly, with how much it usually gets", () => {
    const t = problemText({ kind: "stopped", lastEventAt: new Date("2026-12-09T09:42:00Z"), usualPerHour: 23.4 }, site);
    expect(t.title).toBe("nexus-ui.com stopped sending visits");
    expect(t.body).toBe("No visit has been counted since Dec 9, 3:12 PM UTC+5:30. At this time of day it usually gets about 25 visits an hour.");
    expect(t.action).toEqual({ label: "Check the install", href: "/dashboard/s1/install" });
    expect(problemText({ kind: "stopped", lastEventAt: NOW, usualPerHour: 0.4 }, site).body).toContain("a few visits a day");
    expect(problemText({ kind: "stopped", lastEventAt: NOW, usualPerHour: 1 }, site).body).toContain("about 1 visit an hour");
  });
  it("names the refused origin and the setting that fixes it", () => {
    const t = problemText({ kind: "refused", reason: "origin_not_allowed", detail: "https://www.nexus-ui.com", lastEventAt: new Date("2026-12-09T09:42:00Z") }, site);
    expect(t.title).toBe("Visits from https://www.nexus-ui.com are being turned away");
    expect(t.body).toContain("is not in this site's allowed origins");
    expect(t.body).toContain("since Dec 9, 3:12 PM");
    expect(t.fix).toContain("Allowed origins");
    expect(t.action.href).toBe("/dashboard/s1/settings");
  });
  it("has words for every refusal", () => {
    for (const r of ["origin_not_allowed", "url_origin_mismatch", "invalid_json", "invalid_batch", "payload_too_large"] as const) {
      const t = refusalText(r, "", "one.com", "s1");
      expect(t.headline.length).toBeGreaterThan(10);
      expect(t.body.length).toBeGreaterThan(20);
      expect(t.fix.length).toBeGreaterThan(20);
    }
  });
  it("sends the Product mode tag fix to the setup prompt, with no raw tag to copy", () => {
    const t = tagIdsText("s1");
    expect(t).not.toHaveProperty("tag");
    expect(t.body).toContain("Visits still count");
    expect(t.fix).toContain("setup prompt");
    expect(t.action).toEqual({ label: "Update the tag", href: "/dashboard/s1/install" });
  });
});

function incidentStoreTests(name: string, make: () => Promise<IncidentStore>) {
  describe(name, () => {
    const stopped: HealthProblem = { kind: "stopped", lastEventAt: ago(2 * HOUR), usualPerHour: 12.5 };
    const refused: HealthProblem = { kind: "refused", reason: "origin_not_allowed", detail: "https://www.one.com", lastEventAt: ago(HOUR) };

    it("opens one incident at a time and reads it back", async () => {
      const store = await make();
      expect(await store.open("s1", stopped, NOW)).toBe(true);
      expect(await store.open("s1", refused, NOW)).toBe(false);
      expect(await store.get("s1")).toEqual({ siteId: "s1", problem: stopped, startedAt: NOW, notifiedAt: null, resolvedAt: null, lastNotifiedAt: null });
      expect((await store.listOpen()).map((i) => i.siteId)).toEqual(["s1"]);
    });

    it("updates what an open incident says", async () => {
      const store = await make();
      await store.open("s1", stopped, NOW);
      await store.refresh("s1", refused);
      expect((await store.get("s1"))!.problem).toEqual(refused);
    });

    it("claims the email once, honours the cooldown, and can hand a claim back", async () => {
      const store = await make();
      await store.open("s1", stopped, NOW);
      const claim = await store.claimNotify("s1", NOW, ago(DAY));
      expect(claim).toEqual({ previous: null });
      expect(await store.claimNotify("s1", NOW, ago(DAY))).toBeUndefined();
      await store.unclaimNotify("s1", null);
      expect(await store.claimNotify("s1", NOW, ago(DAY))).toEqual({ previous: null });
      // Closed, then broken again an hour later: the cooldown holds the second email back.
      expect((await store.resolve("s1", NOW))!.notifiedAt).toEqual(NOW);
      const later = new Date(NOW.getTime() + HOUR);
      expect(await store.open("s1", refused, later)).toBe(true);
      expect((await store.get("s1"))!.lastNotifiedAt).toEqual(NOW);
      expect(await store.claimNotify("s1", later, new Date(later.getTime() - DAY))).toBeUndefined();
      const nextDay = new Date(NOW.getTime() + DAY + MIN);
      expect(await store.claimNotify("s1", nextDay, new Date(nextDay.getTime() - DAY))).toEqual({ previous: NOW });
    });

    it("resolves only an open incident", async () => {
      const store = await make();
      expect(await store.resolve("s1", NOW)).toBeNull();
      await store.open("s1", stopped, NOW);
      expect(await store.resolve("s1", NOW)).toMatchObject({ siteId: "s1", resolvedAt: null });
      expect(await store.resolve("s1", NOW)).toBeNull();
      expect(await store.listOpen()).toEqual([]);
      expect((await store.get("s1"))!.resolvedAt).toEqual(NOW);
    });
  });
}

incidentStoreTests("memory incident store", async () => createMemoryIncidentStore());

describe("health monitor", () => {
  const sites: Record<string, HealthSite> = {
    s1: { id: "s1", domain: "one.com", workspaceId: "w1", timezone: "UTC" },
    s2: { id: "s2", domain: "two.com", workspaceId: "w1", timezone: "UTC" },
  };

  function setup(events: ActivityEvent[], opts: { failNotify?: boolean } = {}) {
    let now = NOW;
    const list = [...events];
    const signals = createMemorySiteSignalStore();
    const incidents = createMemoryIncidentStore();
    const sent: HealthNotice[] = [];
    const errors: unknown[] = [];
    let failNotify = opts.failNotify ?? false;
    const monitor = createHealthMonitor({
      activity: new MemoryActivity(() => list),
      signals,
      incidents,
      site: async (id) => sites[id] ?? null,
      notify: async (n) => {
        if (failNotify) throw new Error("mail down");
        sent.push(n);
      },
      now: () => now,
      onError: (e) => errors.push(e),
    });
    return {
      monitor,
      signals,
      incidents,
      sent,
      errors,
      add: (e: ActivityEvent[]) => list.push(...e),
      at: (d: Date) => (now = d),
      setFailNotify: (v: boolean) => (failNotify = v),
    };
  }

  it("leaves healthy and never-counted sites alone", async () => {
    const h = setup(steady("s1", 25, ago(6 * HOUR), ago(MIN)));
    await h.signals.record("s2", "origin_not_allowed", "http://localhost:3000", ago(MIN));
    expect(await h.monitor.run()).toEqual({ checked: 0, opened: 0, resolved: 0, notified: 0, failed: 0 });
    expect(h.sent).toEqual([]);
  });

  it("opens an incident for a stopped site, emails once, and says when counting is back", async () => {
    const h = setup(week("s1", 25, ago(90 * MIN)));
    expect(await h.monitor.run()).toMatchObject({ opened: 1, notified: 1, failed: 0 });
    expect(h.sent).toHaveLength(1);
    expect(h.sent[0]).toMatchObject({ type: "problem", site: sites.s1, problem: { kind: "stopped" } });
    // Ten minutes later, still broken: no second email.
    h.at(new Date(NOW.getTime() + 10 * MIN));
    expect(await h.monitor.run()).toMatchObject({ opened: 0, notified: 0 });
    // A visit is counted again.
    h.add([{ site_id: "s1", ts: new Date(NOW.getTime() + 15 * MIN).toISOString(), type: "pageview" }]);
    h.at(new Date(NOW.getTime() + 20 * MIN));
    expect(await h.monitor.run()).toMatchObject({ resolved: 1 });
    expect(h.sent.map((n) => n.type)).toEqual(["problem", "recovered"]);
    expect(await h.incidents.listOpen()).toEqual([]);
  });

  it("names the refusal behind it as soon as a few visits were due", async () => {
    const h = setup(steady("s1", 25, ago(6 * HOUR), ago(20 * MIN)));
    await h.signals.record("s1", "origin_not_allowed", "https://www.one.com", ago(18 * MIN));
    await h.signals.record("s1", "origin_not_allowed", "https://www.one.com", ago(3 * MIN));
    await h.monitor.run();
    expect(h.sent).toHaveLength(1);
    expect(h.sent[0]).toMatchObject({ problem: { kind: "refused", reason: "origin_not_allowed", detail: "https://www.one.com" } });
  });

  it("keeps the email owed when sending fails, and sends it on the next run", async () => {
    const h = setup(week("s1", 25, ago(90 * MIN)), { failNotify: true });
    expect(await h.monitor.run()).toMatchObject({ opened: 1, notified: 0, failed: 1 });
    expect((await h.incidents.get("s1"))!.notifiedAt).toBeNull();
    h.setFailNotify(false);
    h.at(new Date(NOW.getTime() + 10 * MIN));
    expect(await h.monitor.run()).toMatchObject({ opened: 0, notified: 1, failed: 0 });
  });

  it("does not email the recovery of an incident it never emailed about", async () => {
    const h = setup(week("s1", 25, ago(90 * MIN)), { failNotify: true });
    await h.monitor.run();
    h.setFailNotify(false);
    h.add([{ site_id: "s1", ts: new Date(NOW.getTime() + MIN).toISOString(), type: "pageview" }]);
    h.at(new Date(NOW.getTime() + 2 * MIN));
    expect(await h.monitor.run()).toMatchObject({ resolved: 1, notified: 0 });
    expect(h.sent).toEqual([]);
  });

  it("closes a stopped warning the rules no longer see, without a 'counting again' email", async () => {
    // A new site that had a few test visits, flagged by older rules.
    const h = setup(steady("s1", 30, ago(5 * HOUR), ago(4 * HOUR)));
    await h.incidents.open("s1", { kind: "stopped", lastEventAt: ago(4 * HOUR), usualPerHour: 30 }, ago(3 * HOUR));
    expect(await h.monitor.run()).toMatchObject({ resolved: 1, opened: 0, notified: 0 });
    expect(await h.incidents.listOpen()).toEqual([]);
    expect(h.sent).toEqual([]);
  });

  it("keeps the warning of a busy site that has been silent for days", async () => {
    const h = setup(steady("s1", 25, ago(14 * DAY), ago(6 * DAY)));
    await h.incidents.open("s1", { kind: "stopped", lastEventAt: ago(6 * DAY), usualPerHour: 25 }, ago(6 * DAY - HOUR));
    await h.monitor.run();
    expect((await h.incidents.listOpen()).map((i) => i.siteId)).toEqual(["s1"]);
  });

  it("emails nobody when a small site has a quiet afternoon", async () => {
    const h = setup(week("s1", 1, ago(5 * HOUR)));
    expect(await h.monitor.run()).toMatchObject({ opened: 0, notified: 0 });
    expect(h.sent).toEqual([]);
  });

  it("skips deleted sites and keeps going after one site fails", async () => {
    const h = setup([...week("gone", 25, ago(90 * MIN)), ...week("s2", 25, ago(90 * MIN))]);
    expect(await h.monitor.run()).toMatchObject({ checked: 2, opened: 1, failed: 0 });
    expect(h.sent.map((n) => n.site.id)).toEqual(["s2"]);
  });
});

describe("health emails", () => {
  const site: HealthSite = { id: "s1", domain: "one.com", workspaceId: "w1", timezone: "UTC" };
  it("words the problem and the recovery", () => {
    const p = healthEmail({ type: "problem", site, problem: { kind: "stopped", lastEventAt: ago(2 * HOUR), usualPerHour: 25 }, at: NOW }, "https://logbeam.io");
    expect(p.subject).toBe("one.com stopped sending visits");
    expect(p.action.url).toBe("https://logbeam.io/dashboard/s1/install");
    const refused = healthEmail({ type: "problem", site, problem: { kind: "refused", reason: "invalid_json", detail: "", lastEventAt: null }, at: NOW }, "https://logbeam.io");
    expect(refused.subject).toBe("Visits to one.com are not being counted");
    const back = healthEmail(
      { type: "recovered", site, at: NOW, incident: { siteId: "s1", problem: { kind: "stopped", lastEventAt: ago(2 * HOUR), usualPerHour: 25 }, startedAt: ago(HOUR), notifiedAt: ago(HOUR), resolvedAt: null, lastNotifiedAt: ago(HOUR) } },
      "https://logbeam.io",
    );
    expect(back.subject).toBe("one.com is being counted again");
  });

  it("sends to every owner and admin, and throws when there is nobody or the provider refuses", async () => {
    const mailer = createMemoryMailer();
    const n: HealthNotice = { type: "problem", site, problem: { kind: "stopped", lastEventAt: ago(2 * HOUR), usualPerHour: 25 }, at: NOW };
    await createHealthDelivery({ mailer, recipients: async () => ["a@x.com", "b@x.com"], baseUrl: () => "https://logbeam.io" })(n);
    expect(mailer.outbox.map((m) => m.to)).toEqual(["a@x.com", "b@x.com"]);
    expect(mailer.outbox[0]!.subject).toBe("one.com stopped sending visits");
    expect(mailer.outbox[0]!.html).toContain("https://logbeam.io/dashboard/s1/install");
    await expect(createHealthDelivery({ mailer, recipients: async () => [], baseUrl: () => "https://logbeam.io" })(n)).rejects.toThrow(/no owner or admin/);
  });

  it("also emails the site's confirmed extra addresses, with a stop link and the one-click header", async () => {
    const mailer = createMemoryMailer();
    const n: HealthNotice = { type: "problem", site, problem: { kind: "stopped", lastEventAt: ago(2 * HOUR), usualPerHour: 25 }, at: NOW };
    await createHealthDelivery({ mailer, recipients: async () => ["a@x.com"], extras: async () => [{ email: "dev@agency.com", stopToken: "stop_1" }], baseUrl: () => "https://logbeam.io" })(n);
    expect(mailer.outbox.map((m) => m.to)).toEqual(["a@x.com", "dev@agency.com"]);
    expect(mailer.outbox[0]!.unsubscribeUrl).toBeUndefined();
    expect(mailer.outbox[1]!.unsubscribeUrl).toBe("https://logbeam.io/api/alert-emails/stop?token=stop_1");
    expect(mailer.outbox[1]!.html).toContain("https://logbeam.io/alert-emails/stop?token=stop_1");
    // Nobody in the workspace to email, but someone confirmed: they still hear about it.
    const only = createMemoryMailer();
    await createHealthDelivery({ mailer: only, recipients: async () => [], extras: async () => [{ email: "dev@agency.com", stopToken: "stop_1" }], baseUrl: () => "https://logbeam.io" })(n);
    expect(only.outbox.map((m) => m.to)).toEqual(["dev@agency.com"]);
  });
});

// Runs against a real Postgres when TEST_DATABASE_URL is set (CI does); skipped otherwise.
const url = process.env.TEST_DATABASE_URL;
describe.skipIf(!url)("postgres incident store", () => {
  let pool: Pool;
  const sql = (f: string) => readFileSync(new URL(`../../../../db/postgres/${f}`, import.meta.url), "utf8");
  beforeAll(async () => {
    const setup = new Pool({ connectionString: url });
    await setup.query("DROP SCHEMA IF EXISTS site_health_web_test CASCADE; CREATE SCHEMA site_health_web_test");
    await setup.end();
    pool = new Pool({ connectionString: url, options: "-c search_path=site_health_web_test" });
    for (const f of ["001_auth.sql", "002_sites.sql", "034_site_health.sql"]) await pool.query(sql(f));
  });
  afterAll(async () => {
    await pool?.end();
  });

  incidentStoreTests("on postgres", async () => {
    await pool.query("TRUNCATE sites, workspaces CASCADE");
    await pool.query("INSERT INTO workspaces (id, name) VALUES ('w1', 'one')");
    await pool.query("INSERT INTO sites (id, workspace_id, domain, name, public_key, allowed_origins) VALUES ('s1', 'w1', 'one.com', 'one', 'k1', '{}')");
    return createPostgresIncidentStore(pool);
  });

  it("drops a site's incident with the site, and refuses an unknown kind", async () => {
    const store = createPostgresIncidentStore(pool);
    await store.open("s1", { kind: "stopped", lastEventAt: ago(HOUR), usualPerHour: 3 }, NOW);
    await pool.query("DELETE FROM sites WHERE id = 's1'");
    expect(await store.get("s1")).toBeNull();
    await expect(pool.query("INSERT INTO site_health_incidents (site_id, kind, started_at) VALUES ('s1', 'down', now())")).rejects.toThrow();
  });
});

describe("chooseNotice", () => {
  const site = { id: "s1", domain: "one.com", timezone: "UTC", mode: "product" };
  const open = { siteId: "s1", problem: { kind: "stopped", lastEventAt: ago(2 * HOUR), usualPerHour: 25 } as HealthProblem, startedAt: ago(HOUR), notifiedAt: null, resolvedAt: null, lastNotifiedAt: null };
  const refused = signal("origin_not_allowed", ago(30 * MIN), ago(2 * MIN), "https://www.one.com");
  const noIds = signal("ids_missing", ago(DAY), ago(MIN));

  it("puts an open incident first", () => {
    expect(chooseNotice({ site, incident: open, signals: [refused, noIds], lastEventAt: null, now: NOW })).toMatchObject({ tone: "critical", title: "one.com stopped sending visits" });
  });
  it("then fresh refusals with nothing counted since, then the Product mode tag", () => {
    expect(chooseNotice({ site, incident: { ...open, resolvedAt: ago(MIN) }, signals: [refused, noIds], lastEventAt: ago(HOUR), now: NOW })).toMatchObject({
      tone: "warning",
      title: "Visits from https://www.one.com are being turned away",
    });
    const tag = chooseNotice({ site, incident: null, signals: [refused, noIds], lastEventAt: ago(MIN / 2), now: NOW });
    expect(tag).toMatchObject({ tone: "info", title: "Your LogBeam tag needs one update", action: { href: "/dashboard/s1/install" } });
  });
  it("leaves the tag notice out on the setup pages, which say it in their steps", () => {
    const info = { tone: "info" as const };
    expect(noticeHiddenOn(info, "/dashboard/s1/install")).toBe(true);
    expect(noticeHiddenOn(info, "/dashboard/s1/settings/install")).toBe(true);
    expect(noticeHiddenOn(info, "/dashboard/s1")).toBe(false);
    expect(noticeHiddenOn(info, "/dashboard/s1/people")).toBe(false);
    expect(noticeHiddenOn(info, null)).toBe(false);
    // Visits not counting is news everywhere, the setup pages included.
    expect(noticeHiddenOn({ tone: "critical" }, "/dashboard/s1/install")).toBe(false);
    expect(noticeHiddenOn({ tone: "warning" }, "/dashboard/s1/install")).toBe(false);
  });
  it("names each problem with a key, so closing one hides only that problem", () => {
    expect(chooseNotice({ site, incident: open, signals: [], lastEventAt: null, now: NOW })?.key).toBe(`incident:${ago(HOUR).toISOString()}`);
    const later = { ...open, startedAt: ago(MIN) };
    expect(chooseNotice({ site, incident: later, signals: [], lastEventAt: null, now: NOW })?.key).toBe(`incident:${ago(MIN).toISOString()}`);
    expect(chooseNotice({ site, incident: null, signals: [refused], lastEventAt: ago(HOUR), now: NOW })?.key).toBe("refused:origin_not_allowed:https://www.one.com");
    const other = signal("origin_not_allowed", ago(30 * MIN), ago(2 * MIN), "https://shop.one.com");
    expect(chooseNotice({ site, incident: null, signals: [other], lastEventAt: ago(HOUR), now: NOW })?.key).toBe("refused:origin_not_allowed:https://shop.one.com");
    expect(chooseNotice({ site, incident: null, signals: [noIds], lastEventAt: null, now: NOW })?.key).toBe(`tag-ids:${ago(DAY).toISOString()}`);
  });
  it("shows no notice for visits refused only from localhost", () => {
    const local = signal("origin_not_allowed", ago(30 * MIN), ago(MIN), "http://localhost:3247");
    expect(chooseNotice({ site: { ...site, mode: "private" }, incident: null, signals: [local], lastEventAt: ago(HOUR), now: NOW })).toBeNull();
  });
  it("says nothing when all is well", () => {
    expect(chooseNotice({ site, incident: null, signals: [], lastEventAt: null, now: NOW })).toBeNull();
    expect(chooseNotice({ site: { ...site, mode: "private" }, incident: null, signals: [noIds], lastEventAt: null, now: NOW })).toBeNull();
  });
});
