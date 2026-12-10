import { describe, expect, it, vi } from "vitest";
import { handleRealtime } from "./handler";
import { MemoryRealtime } from "./memory";
import type { RealtimeSource } from "./types";

const now = new Date("2026-12-04T10:30:00Z");
const source = () => MemoryRealtime.of([]);

describe("handleRealtime", () => {
  it("rejects requests without a session", async () => {
    const r = await handleRealtime({ userId: null, siteId: "s1", canRead: () => true, source, now });
    expect(r.status).toBe(401);
  });

  it("returns 404 for a missing or unreadable site", async () => {
    expect((await handleRealtime({ userId: "u1", siteId: null, canRead: () => true, source, now })).status).toBe(404);
    expect((await handleRealtime({ userId: "u1", siteId: "other", canRead: async () => false, source, now })).status).toBe(404);
  });

  it("lets anyone read the public demo, and only that site", async () => {
    const canRead = vi.fn(() => false);
    expect((await handleRealtime({ userId: null, siteId: "demo", canRead, source, now, publicRead: true })).status).toBe(200);
    expect(canRead).not.toHaveBeenCalled();
    expect((await handleRealtime({ userId: null, siteId: null, canRead, source, now, publicRead: true })).status).toBe(401);
    expect((await handleRealtime({ userId: null, siteId: "s1", canRead: () => true, source, now, publicRead: false })).status).toBe(401);
  });

  it("returns the snapshot", async () => {
    const r = await handleRealtime({ userId: "u1", siteId: "s1", canRead: () => true, source, now });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ visitors: 0, now: now.toISOString() });
  });

  it("maps store failures to 503 without leaking the error", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const broken: RealtimeSource = { snapshot: async () => { throw new Error("connect ECONNREFUSED 10.0.0.1:8123"); } };
    const r = await handleRealtime({ userId: "u1", siteId: "s1", canRead: () => true, source: () => broken, now });
    expect(r).toEqual({ status: 503, body: { error: "Live data is unavailable right now" } });
    spy.mockRestore();
  });

  it("passes options through to the source", async () => {
    const snapshot = vi.fn(async () => ({ now: now.toISOString(), windowMinutes: 5, visitors: 0, pageviews: 0, pages: [], countries: [], minutes: [], feed: [] }));
    await handleRealtime({ userId: "u1", siteId: "s1", canRead: () => true, source: () => ({ snapshot }), now, options: { pageLimit: 1, feedLimit: 1 } });
    expect(snapshot).toHaveBeenCalledWith("s1", now, { pageLimit: 1, feedLimit: 1 });
  });
});
