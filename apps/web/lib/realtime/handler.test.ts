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
});

