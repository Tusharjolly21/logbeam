import type { ClickHouseClient } from "@clickhouse/client-web";
import { describe, expect, it, vi } from "vitest";
import { ClickHouseEventPresence } from "./clickhouse";
import { handleInstallStatus } from "./handler";
import { MemoryEventPresence } from "./memory";
import { LIVE_POLL_MS, WAITING_POLL_MS, installView, nextInstallPoll, toInstallStatus } from "./status";
import type { EventPresenceSource } from "./types";

const now = new Date("2026-12-07T10:00:00Z");

describe("MemoryEventPresence", () => {
  const events = [
    { site_id: "s1", ts: "2026-12-07T09:58:00.000Z", type: "pageview" },
    { site_id: "s1", ts: "2026-12-07T09:59:30.000Z", type: "event" },
    { site_id: "s1", ts: "2026-12-07T09:59:50.000Z", type: "identify" },
    { site_id: "s2", ts: "2026-12-07T09:59:59.000Z", type: "pageview" },
  ];

  it("returns the newest page view or custom event of the site", async () => {
    expect(await MemoryEventPresence.of(events).lastEventAt("s1")).toEqual(new Date("2026-12-07T09:59:30.000Z"));
  });

  it("finds the oldest page view or custom event, when counting began", async () => {
    expect(await MemoryEventPresence.of(events).firstEventAt("s1")).toEqual(new Date("2026-12-07T09:58:00.000Z"));
    expect(await MemoryEventPresence.of(events).firstEventAt("missing")).toBeNull();
  });

  it("ignores identify calls and other sites", async () => {
    const onlyIdentify = [{ site_id: "s3", ts: "2026-12-07T09:00:00.000Z", type: "identify" }];
    expect(await MemoryEventPresence.of([...events, ...onlyIdentify]).lastEventAt("s3")).toBeNull();
    expect(await MemoryEventPresence.of(events).lastEventAt("missing")).toBeNull();
  });
});

describe("MemoryEventPresence.lastSeen", () => {
  const events = [
    { site_id: "s1", ts: "2026-12-07T09:00:00.000Z", type: "event", name: "signup" },
    { site_id: "s1", ts: "2026-12-07T09:30:00.000Z", type: "event", name: "outbound_click" },
    { site_id: "s1", ts: "2026-12-06T08:00:00.000Z", type: "vitals", name: "web_vitals" },
    { site_id: "s1", ts: "2026-12-05T08:00:00.000Z", type: "scroll", name: "" },
    { site_id: "s1", ts: "2026-12-04T08:00:00.000Z", type: "identify", name: "" },
    { site_id: "s1", ts: "2026-12-03T08:00:00.000Z", type: "problem", name: "lb:rage_click" },
    { site_id: "s2", ts: "2026-12-07T09:59:00.000Z", type: "event", name: "file_download" },
  ];

  it("finds the newest custom event, leaving out the link clicks the script records by itself", async () => {
    const presence = MemoryEventPresence.of(events);
    expect(await presence.lastSeen("s1", "custom_events")).toEqual(new Date("2026-12-07T09:00:00.000Z"));
    expect(await presence.lastSeen("s2", "custom_events")).toBeNull();
  });

  it("finds the newest web vitals measurement", async () => {
    const presence = MemoryEventPresence.of(events);
    expect(await presence.lastSeen("s1", "vitals")).toEqual(new Date("2026-12-06T08:00:00.000Z"));
    expect(await presence.lastSeen("s2", "vitals")).toBeNull();
  });

  it("finds the newest scroll depth report and identify call", async () => {
    const presence = MemoryEventPresence.of(events);
    expect(await presence.lastSeen("s1", "scroll")).toEqual(new Date("2026-12-05T08:00:00.000Z"));
    expect(await presence.lastSeen("s1", "identify")).toEqual(new Date("2026-12-04T08:00:00.000Z"));
    expect(await presence.lastSeen("s2", "identify")).toBeNull();
  });

  it("finds the newest site problem, and never mistakes one for a custom event", async () => {
    const presence = MemoryEventPresence.of(events);
    expect(await presence.lastSeen("s1", "problem")).toEqual(new Date("2026-12-03T08:00:00.000Z"));
    expect(await presence.lastSeen("s2", "problem")).toBeNull();
  });

  it("finds the newest sale or refund, the rows the Revenue report counts", async () => {
    const presence = MemoryEventPresence.of([
      ...events,
      { site_id: "s1", ts: "2026-12-02T08:00:00.000Z", type: "purchase", name: "" },
      { site_id: "s1", ts: "2026-12-02T09:00:00.000Z", type: "refund", name: "" },
    ]);
    expect(await presence.lastSeen("s1", "payments")).toEqual(new Date("2026-12-02T09:00:00.000Z"));
    expect(await presence.lastSeen("s2", "payments")).toBeNull();
  });
});

describe("ClickHouseEventPresence", () => {
  function fakeClient(rows: unknown[]) {
    const calls: { query: string; query_params: Record<string, unknown> }[] = [];
    const client = {
      query: async (args: (typeof calls)[number]) => {
        calls.push(args);
        return { json: async () => rows };
      },
    } as unknown as ClickHouseClient;
    return { client, calls };
  }

  it("binds the site as a parameter and reads one row in key order", async () => {
    const { client, calls } = fakeClient([]);
    expect(await new ClickHouseEventPresence(client).lastEventAt("s'; DROP TABLE x")).toBeNull();
    const [call] = calls;
    expect(call!.query).not.toContain("DROP");
    expect(call!.query).toContain("site_id = {site:String}");
    expect(call!.query).toContain("type IN ('pageview', 'event')");
    expect(call!.query).toMatch(/ORDER BY ts DESC LIMIT 1/);
    expect(call!.query).not.toMatch(/\bFINAL\b/);
    expect(call!.query_params).toEqual({ site: "s'; DROP TABLE x" });
  });

  it("asks for one feature's newest event the same way", async () => {
    const { client, calls } = fakeClient([{ ts: "2026-12-07 09:00:00.000" }]);
    const presence = new ClickHouseEventPresence(client);
    expect(await presence.lastSeen("s1", "custom_events")).toEqual(new Date("2026-12-07T09:00:00.000Z"));
    expect(calls[0]!.query).toContain("type = 'event' AND name NOT IN ('outbound_click', 'file_download')");
    expect(calls[0]!.query).toMatch(/ORDER BY ts DESC LIMIT 1/);
    expect(calls[0]!.query_params).toEqual({ site: "s1" });
    await presence.lastSeen("s1", "vitals");
    expect(calls[1]!.query).toContain("type = 'vitals'");
    await presence.lastSeen("s1", "scroll");
    expect(calls[2]!.query).toContain("type = 'scroll'");
    await presence.lastSeen("s1", "identify");
    expect(calls[3]!.query).toContain("type = 'identify'");
    await presence.lastSeen("s1", "problem");
    expect(calls[4]!.query).toContain("type = 'problem'");
    await presence.lastSeen("s1", "payments");
    expect(calls[5]!.query).toContain("type IN ('purchase', 'refund')");
  });

  it("reads the oldest event in key order for when counting began", async () => {
    const { client, calls } = fakeClient([{ ts: "2026-12-09 10:41:00.000" }]);
    expect(await new ClickHouseEventPresence(client).firstEventAt("s1")).toEqual(new Date("2026-12-09T10:41:00.000Z"));
    expect(calls[0]!.query).toContain("type IN ('pageview', 'event')");
    expect(calls[0]!.query).toMatch(/ORDER BY ts ASC LIMIT 1/);
  });

  it("parses ClickHouse's UTC timestamp", async () => {
    const { client } = fakeClient([{ ts: "2026-12-07 09:59:30.250" }]);
    expect(await new ClickHouseEventPresence(client).lastEventAt("s1")).toEqual(new Date("2026-12-07T09:59:30.250Z"));
  });
});

describe("toInstallStatus", () => {
  it("is on hold until the first event", () => {
    expect(toInstallStatus(null, now)).toEqual({ now: now.toISOString(), state: "on_hold", lastEventAt: null });
  });

  it("is live once an event exists", () => {
    const last = new Date("2026-12-07T09:59:00Z");
    expect(toInstallStatus(last, now)).toEqual({ now: now.toISOString(), state: "live", lastEventAt: last.toISOString() });
  });
});

describe("nextInstallPoll", () => {
  it("polls quickly while waiting and slowly once live", () => {
    expect(nextInstallPoll(null, 0)).toBe(WAITING_POLL_MS);
    expect(nextInstallPoll("on_hold", 0)).toBe(WAITING_POLL_MS);
    expect(nextInstallPoll("live", 0)).toBe(LIVE_POLL_MS);
  });

  it("backs off after failures, capped at a minute", () => {
    expect(nextInstallPoll("on_hold", 1)).toBe(6_000);
    expect(nextInstallPoll("on_hold", 2)).toBe(12_000);
    expect(nextInstallPoll("on_hold", 10)).toBe(60_000);
  });
});

describe("installView", () => {
  it("says it is checking before the first answer", () => {
    expect(installView(null, "example.com")).toMatchObject({ tone: "checking", title: "Checking for events" });
  });

  it("tells the user what to do while on hold", () => {
    const v = installView(toInstallStatus(null, now), "example.com");
    expect(v.tone).toBe("waiting");
    expect(v.title).toBe("Waiting for the first event");
    expect(v.detail).toContain("open example.com in a browser");
  });

  it("confirms events with the time of the last one, by the server's clock", () => {
    const v = installView(toInstallStatus(new Date("2026-12-07T09:57:00Z"), now), "example.com");
    expect(v).toEqual({ tone: "good", title: "Receiving events", detail: "Last event 3m ago." });
  });
});

describe("handleInstallStatus", () => {
  const source = () => MemoryEventPresence.of([{ site_id: "s1", ts: "2026-12-07T09:59:00.000Z", type: "pageview" }]);

  it("rejects requests without a session", async () => {
    expect((await handleInstallStatus({ userId: null, siteId: "s1", canRead: () => true, source, now })).status).toBe(401);
  });

  it("returns 404 for a missing or unreadable site", async () => {
    expect((await handleInstallStatus({ userId: "u1", siteId: null, canRead: () => true, source, now })).status).toBe(404);
    expect((await handleInstallStatus({ userId: "u1", siteId: "s1", canRead: async () => false, source, now })).status).toBe(404);
  });

  it("returns the status", async () => {
    const r = await handleInstallStatus({ userId: "u1", siteId: "s1", canRead: () => true, source, now });
    expect(r).toEqual({ status: 200, body: { now: now.toISOString(), state: "live", lastEventAt: "2026-12-07T09:59:00.000Z" } });
  });

  it("maps store failures to 503 without leaking the error", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const fail = async (): Promise<never> => {
      throw new Error("connect ECONNREFUSED 10.0.0.1:8123");
    };
    const broken: EventPresenceSource = { lastEventAt: fail, lastSeen: fail, firstEventAt: fail };
    const r = await handleInstallStatus({ userId: "u1", siteId: "s1", canRead: () => true, source: () => broken, now });
    expect(r).toEqual({ status: 503, body: { error: "Could not check for events right now" } });
    spy.mockRestore();
  });
});
