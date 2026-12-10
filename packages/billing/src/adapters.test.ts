import { describe, expect, it } from "vitest";
import { USAGE_SQL, createClickHouseUsage } from "./clickhouse-usage";
import { createQuotaGate } from "./quota";
import type { UsageLevel } from "./usage";

describe("createQuotaGate", () => {
  function setup(level: UsageLevel = "ok") {
    let t = 0;
    let current = level;
    let statusCalls = 0;
    const errors: unknown[] = [];
    const gate = createQuotaGate({
      workspaceOfSite: async (s) => (s === "unknown" ? null : s === "boom" ? Promise.reject(new Error("db down")) : "w1"),
      status: async () => (statusCalls++, { usage: { used: 0, limit: 0, hardCap: 0, level: current } }),
      ttlMs: 1000,
      now: () => t,
      onError: (e) => errors.push(e),
    });
    return { gate, errors, calls: () => statusCalls, setLevel: (l: UsageLevel) => void (current = l), advance: (ms: number) => void (t += ms) };
  }

  it("allows until the workspace is blocked", async () => {
    expect(await setup("over").gate.allows("s1")).toBe(true);
    expect(await setup("blocked").gate.allows("s1")).toBe(false);
  });

  it("caches per workspace for the ttl, and invalidate forces a fresh look", async () => {
    const { gate, calls, setLevel, advance } = setup("blocked");
    expect(await gate.allows("s1")).toBe(false);
    setLevel("ok");
    expect(await gate.allows("s1")).toBe(false);
    expect(calls()).toBe(1);
    gate.invalidate("w1");
    expect(await gate.allows("s1")).toBe(true);
    setLevel("blocked");
    advance(1001);
    expect(await gate.allows("s1")).toBe(false);
    expect(calls()).toBe(3);
  });

  it("fails open on lookup errors and unknown sites", async () => {
    const { gate, errors } = setup("blocked");
    expect(await gate.allows("boom")).toBe(true);
    expect(errors).toHaveLength(1);
    expect(await gate.allows("unknown")).toBe(true);
  });
});

describe("createClickHouseUsage", () => {
  it("counts unique event ids over the workspace's sites in the period", async () => {
    const seen: { q: string; p: Record<string, unknown> }[] = [];
    const usage = createClickHouseUsage({
      sitesOf: async () => ["s1", "s2"],
      query: async (q, p) => (seen.push({ q, p }), [{ events: "1234" }]),
    });
    expect(await usage.countEvents("w1", new Date("2026-12-01T00:00:00Z"), new Date("2027-01-01T00:00:00Z"))).toBe(1234);
    expect(seen[0]!.q).toBe(USAGE_SQL);
    expect(USAGE_SQL).toContain("uniqExact(event_id)");
    expect(USAGE_SQL).toContain("type NOT IN ('vitals', 'scroll', 'problem')");
    expect(seen[0]!.p).toEqual({ sites: ["s1", "s2"], start: "2026-12-01 00:00:00.000", end: "2027-01-01 00:00:00.000" });
  });

  it("skips the query for a workspace with no sites and rejects junk counts", async () => {
    let queried = false;
    const none = createClickHouseUsage({ sitesOf: async () => [], query: async () => ((queried = true), []) });
    expect(await none.countEvents("w1", new Date(0), new Date(1))).toBe(0);
    expect(queried).toBe(false);
    const junk = createClickHouseUsage({ sitesOf: async () => ["s1"], query: async () => [{ events: "x" }] });
    await expect(junk.countEvents("w1", new Date(0), new Date(1))).rejects.toThrow(/non-numeric/);
  });
});
