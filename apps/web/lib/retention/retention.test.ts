import { createMemorySiteStore, createSiteService } from "@logbeam/sites";
import { afterEach, describe, expect, it, vi } from "vitest";
import { retentionCutoff } from "./cutoff";
import { deleteSiteWithEvents } from "./delete-site";
import { handleRetentionCron } from "./handler";
import { runRetention } from "./job";
import { MemoryEventPurger, type StoredEvent } from "./memory";
import { retentionPolicy, selfHostedRetentionMonths } from "./policy";
import type { RetentionPolicy } from "./types";

const NOW = new Date("2026-12-07T06:30:00Z");

afterEach(() => vi.restoreAllMocks());

describe("retentionCutoff", () => {
  it("goes back whole calendar months to the start of the UTC day", () => {
    expect(retentionCutoff(NOW, 12).toISOString()).toBe("2025-12-07T00:00:00.000Z");
    expect(retentionCutoff(NOW, 24).toISOString()).toBe("2024-12-07T00:00:00.000Z");
    expect(retentionCutoff(NOW, 48).toISOString()).toBe("2022-12-07T00:00:00.000Z");
    expect(retentionCutoff(new Date("2026-01-15T23:59:59Z"), 1).toISOString()).toBe("2025-12-15T00:00:00.000Z");
  });

  it("clamps to the last day of a shorter month instead of spilling into the next", () => {
    expect(retentionCutoff(new Date("2026-03-31T12:00:00Z"), 1).toISOString()).toBe("2026-02-28T00:00:00.000Z");
    expect(retentionCutoff(new Date("2028-03-31T12:00:00Z"), 1).toISOString()).toBe("2028-02-29T00:00:00.000Z");
    expect(retentionCutoff(new Date("2026-05-31T12:00:00Z"), 13).toISOString()).toBe("2025-04-30T00:00:00.000Z");
  });

  it("refuses retention that is not a positive whole number of months", () => {
    for (const bad of [0, -1, 1.5, Number.NaN]) expect(() => retentionCutoff(NOW, bad)).toThrow(RangeError);
  });
});

describe("selfHostedRetentionMonths and retentionPolicy", () => {
  it("keeps everything unless LOGBEAM_RETENTION_MONTHS is set, and rejects bad values", () => {
    expect(selfHostedRetentionMonths({})).toBeNull();
    expect(selfHostedRetentionMonths({ LOGBEAM_RETENTION_MONTHS: " " })).toBeNull();
    expect(selfHostedRetentionMonths({ LOGBEAM_RETENTION_MONTHS: "18" })).toBe(18);
    for (const bad of ["0", "-3", "1.5", "a year"]) expect(() => selfHostedRetentionMonths({ LOGBEAM_RETENTION_MONTHS: bad })).toThrow(/LOGBEAM_RETENTION_MONTHS/);
  });

  it("asks billing on Cloud and ignores the self-hosted setting there", async () => {
    const service = { getRetentionMonths: vi.fn(async (ws: string) => (ws === "big" ? 48 : 12)) };
    const cloud = retentionPolicy({ enabled: true, service }, { LOGBEAM_RETENTION_MONTHS: "3" });
    expect(await cloud("big")).toBe(48);
    expect(await cloud("small")).toBe(12);
    const selfHosted = retentionPolicy({ enabled: false, service }, { LOGBEAM_RETENTION_MONTHS: "3" });
    expect(await selfHosted("big")).toBe(3);
    expect(service.getRetentionMonths).toHaveBeenCalledTimes(2);
  });
});

/** Two workspaces on different plans, one without a plan, and events of a deleted site. */
async function fixture(policy: Record<string, number | null>) {
  const store = createMemorySiteStore();
  const svc = createSiteService(store);
  const make = async (ws: string, domain: string) => {
    const r = await svc.create(ws, { domain }, { maxSites: 10 });
    if (!r.ok) throw new Error(r.error);
    return r.value.id;
  };
  const small = await make("w-small", "small.example.com");
  const big = await make("w-big", "big.example.com");
  const free = await make("w-none", "none.example.com");
  const quiet = await make("w-small", "quiet.example.com"); // no events yet
  const at = (site: string, ts: string): StoredEvent => ({ site_id: site, ts });
  const events = [
    at(small, "2024-01-01T00:00:00Z"),
    at(small, "2025-12-06T23:59:59.999Z"), // just before its 12-month cutoff
    at(small, "2025-12-07T00:00:00Z"), // on the cutoff: kept
    at(big, "2021-06-01T00:00:00Z"),
    at(big, "2024-01-01T00:00:00Z"), // 35 months old: kept on 48 months
    at(free, "2015-01-01T00:00:00Z"),
    at("deleted-site", "2026-12-01T00:00:00Z"),
    at("deleted-site", "2026-12-02T00:00:00Z"),
  ];
  const purger = new MemoryEventPurger(events);
  const lookup = vi.fn<RetentionPolicy>(async (ws) => policy[ws] ?? null);
  return { store, purger, lookup, ids: { small, big, free, quiet } };
}

describe("runRetention", () => {
  it("deletes what each plan no longer keeps and the events of deleted sites", async () => {
    const { store, purger, lookup, ids } = await fixture({ "w-small": 12, "w-big": 48, "w-none": null });
    const report = await runRetention({ sites: store, purger, policy: lookup, now: NOW });
    expect(report).toEqual({
      status: "done",
      retention: [
        { months: 12, cutoff: "2025-12-07T00:00:00.000Z", sites: 1, rows: 2 },
        { months: 48, cutoff: "2022-12-07T00:00:00.000Z", sites: 1, rows: 1 },
      ],
      orphans: { sites: 1 },
      failedWorkspaces: [],
    });
    expect(purger.events).toEqual([
      { site_id: ids.small, ts: "2025-12-07T00:00:00Z" },
      { site_id: ids.big, ts: "2024-01-01T00:00:00Z" },
      { site_id: ids.free, ts: "2015-01-01T00:00:00Z" },
    ]);
    // Only workspaces with stored events are looked up, once each.
    expect(lookup.mock.calls.map(([ws]) => ws).sort()).toEqual(["w-big", "w-none", "w-small"]);
  });

  it("changes nothing on a second run", async () => {
    const { store, purger, lookup } = await fixture({ "w-small": 12, "w-big": 48 });
    await runRetention({ sites: store, purger, policy: lookup, now: NOW });
    const again = await runRetention({ sites: store, purger, policy: lookup, now: NOW });
    expect(again).toMatchObject({ status: "done", orphans: { sites: 0 } });
    if (again.status === "done") expect(again.retention.every((g) => g.rows === 0)).toBe(true);
  });

  it("waits while an earlier delete is still being applied", async () => {
    const { store, purger, lookup } = await fixture({ "w-small": 12 });
    purger.busy = true;
    const before = purger.events.length;
    expect(await runRetention({ sites: store, purger, policy: lookup, now: NOW })).toEqual({ status: "busy" });
    expect(purger.events.length).toBe(before);
  });

  it("leaves a workspace alone when its plan lookup fails and carries on with the rest", async () => {
    const { store, purger, ids } = await fixture({});
    vi.spyOn(console, "error").mockImplementation(() => {});
    const policy: RetentionPolicy = async (ws) => {
      if (ws === "w-small") throw new Error("billing down");
      return 12;
    };
    const report = await runRetention({ sites: store, purger, policy, now: NOW });
    expect(report).toMatchObject({ status: "done", failedWorkspaces: ["w-small"] });
    expect(purger.events.filter((e) => e.site_id === ids.small)).toHaveLength(3);
    expect(purger.events.filter((e) => e.site_id === ids.big)).toHaveLength(0);
  });

  it("refuses to treat every stored site as deleted when no sites are known", async () => {
    const purger = new MemoryEventPurger([{ site_id: "a", ts: "2026-01-01T00:00:00Z" }]);
    const report = await runRetention({ sites: createMemorySiteStore(), purger, policy: async () => 12, now: NOW });
    expect(report).toEqual({ status: "done", retention: [], orphans: { sites: 0, skipped: "no_known_sites" }, failedWorkspaces: [] });
    expect(purger.events).toHaveLength(1);
  });

  it("never deletes a site created between reading stored ids and listing sites", async () => {
    const { store, purger, lookup } = await fixture({});
    // The new site's first event lands after listSiteIds ran, and its row exists before listAllSites runs.
    const list = purger.listSiteIds.bind(purger);
    vi.spyOn(purger, "listSiteIds").mockImplementation(async () => {
      const ids = await list();
      const made = await createSiteService(store).create("w-new", { domain: "new.example.com" }, { maxSites: 1 });
      if (made.ok) purger.events.push({ site_id: made.value.id, ts: "2026-12-07T06:00:00Z" });
      return ids;
    });
    await runRetention({ sites: store, purger, policy: lookup, now: NOW });
    expect(purger.events.some((e) => e.ts === "2026-12-07T06:00:00Z")).toBe(true);
  });
});

describe("deleteSiteWithEvents", () => {
  it("deletes the site and then its events", async () => {
    const purger = new MemoryEventPurger([
      { site_id: "s1", ts: "2026-12-01T00:00:00Z" },
      { site_id: "s2", ts: "2026-12-01T00:00:00Z" },
    ]);
    const remove = vi.fn(async () => true);
    expect(await deleteSiteWithEvents({ remove, purger }, "w1", "s1")).toBe(true);
    expect(remove).toHaveBeenCalledWith("w1", "s1");
    expect(purger.events.map((e) => e.site_id)).toEqual(["s2"]);
  });

  it("touches no events when the site is not in the workspace", async () => {
    const purger = new MemoryEventPurger([{ site_id: "s1", ts: "2026-12-01T00:00:00Z" }]);
    expect(await deleteSiteWithEvents({ remove: async () => false, purger }, "w2", "s1")).toBe(false);
    expect(purger.events).toHaveLength(1);
  });

  it("still deletes the site when the event delete fails, leaving the events to the retention run", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const purger = new MemoryEventPurger([]);
    vi.spyOn(purger, "deleteSites").mockRejectedValue(new Error("clickhouse down"));
    expect(await deleteSiteWithEvents({ remove: async () => true, purger }, "w1", "s1")).toBe(true);
    expect(error).toHaveBeenCalledOnce();
  });

  it("works without an event store (demo mode)", async () => {
    expect(await deleteSiteWithEvents({ remove: async () => true, purger: null }, "w1", "s1")).toBe(true);
  });
});

describe("handleRetentionCron", () => {
  const report = { status: "busy" as const };
  const run = vi.fn(async () => report);

  it("does not exist without CRON_SECRET", async () => {
    expect(await handleRetentionCron({ authorization: "Bearer x", secret: undefined, run })).toMatchObject({ status: 404 });
    expect(await handleRetentionCron({ authorization: "Bearer ", secret: "", run })).toMatchObject({ status: 404 });
    expect(run).not.toHaveBeenCalled();
  });

  it("needs the exact bearer secret", async () => {
    for (const authorization of [null, "", "Bearer", "Bearer wrong", "bearer s3cret-value", "s3cret-value", "Bearer s3cret-value2"]) {
      expect(await handleRetentionCron({ authorization, secret: "s3cret-value", run })).toMatchObject({ status: 401 });
    }
    expect(run).not.toHaveBeenCalled();
  });

  it("runs and returns the report", async () => {
    vi.spyOn(console, "info").mockImplementation(() => {});
    expect(await handleRetentionCron({ authorization: "Bearer s3cret-value", secret: "s3cret-value", run })).toEqual({ status: 200, body: report });
  });

  it("answers 503 without an event store and 500 when the run fails", async () => {
    expect(await handleRetentionCron({ authorization: "Bearer k", secret: "k", run: null })).toMatchObject({ status: 503 });
    vi.spyOn(console, "error").mockImplementation(() => {});
    const failing = async () => {
      throw new Error("boom");
    };
    expect(await handleRetentionCron({ authorization: "Bearer k", secret: "k", run: failing })).toEqual({
      status: 500,
      body: { error: "Retention run failed. Check the server logs." },
    });
  });
});
