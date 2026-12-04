import { describe, expect, it } from "vitest";
import type { Goal } from "../goals/types";
import { resolveRange } from "../range";
import { MemoryStats, type StoredEvent } from "../stats/memory";
import { withDemoFunnels } from "./demo";
import { MemoryFunnelStore } from "./memory-store";
import { PostgresFunnelStore } from "./postgres-store";
import { loadFunnelReport } from "./report";
import { MAX_FUNNELS_PER_SITE, type Funnel, type FunnelStep } from "./types";
import { parseFunnelInput } from "./validate";
import type { SqlClient } from "../sql";

const now = new Date("2026-12-04T15:30:00Z");
const range = resolveRange({ range: "7d" }, now);

let n = 0;
const at = (ts: string, visitor: string, path: string, extra: Partial<StoredEvent> = {}): StoredEvent => ({
  event_id: `e${++n}`,
  site_id: "s1",
  ts,
  type: "pageview",
  name: "page_view",
  host: "example.com",
  path,
  referrer: "",
  utm: {},
  country: "",
  device: "",
  browser: "",
  os: "",
  visitor_id: visitor,
  props: "{}",
  ...extra,
});
const signup = (ts: string, visitor: string) => at(ts, visitor, "/signup", { type: "event", name: "signup" });

const steps: FunnelStep[] = [
  { kind: "page", match: "/pricing", name: "Pricing" },
  { kind: "page", match: "/signup", name: "Signup page" },
  { kind: "event", match: "signup", name: "Signed up" },
];

describe("MemoryStats.funnel", () => {
  const stats = new MemoryStats([
    // a: full funnel, with an unrelated page in between
    at("2026-12-03T10:00:00Z", "a", "/pricing"),
    at("2026-12-03T10:01:00Z", "a", "/docs"),
    at("2026-12-03T10:02:00Z", "a", "/signup"),
    signup("2026-12-03T10:03:00Z", "a"),
    // b: steps 1 and 2 only
    at("2026-12-03T11:00:00Z", "b", "/pricing"),
    at("2026-12-03T11:05:00Z", "b", "/signup"),
    // c: signup page before pricing, so only step 1 counts
    at("2026-12-03T12:00:00Z", "c", "/signup"),
    at("2026-12-03T12:01:00Z", "c", "/pricing"),
    // d: pricing on Dec 3, the rest on Dec 4 -> two visitor-days: step 1 only on the first, nothing on the second
    at("2026-12-03T23:59:00Z", "d", "/pricing"),
    at("2026-12-04T00:01:00Z", "d", "/signup"),
    signup("2026-12-04T00:02:00Z", "d"),
    // e: never reaches step 1
    at("2026-12-03T13:00:00Z", "e", "/"),
    // other site
    { ...at("2026-12-03T10:00:00Z", "z", "/pricing"), site_id: "other" },
  ]);

  it("counts visitors reaching each step in order, per visitor-day", async () => {
    expect(await stats.funnel("s1", range, steps)).toEqual([4, 2, 1]);
  });

  it("returns nothing for no steps and zeros for an empty range", async () => {
    expect(await stats.funnel("s1", range, [])).toEqual([]);
    expect(await stats.funnel("s1", resolveRange({ range: "custom", from: "2026-10-01", to: "2026-10-02" }, now), steps)).toEqual([0, 0, 0]);
  });

  it("does not let one event complete two consecutive identical steps", async () => {
    const twice: FunnelStep[] = [steps[0]!, steps[0]!];
    const s = new MemoryStats([at("2026-12-03T10:00:00Z", "a", "/pricing"), at("2026-12-03T10:00:00Z", "b", "/pricing"), at("2026-12-03T10:05:00Z", "b", "/pricing")]);
    expect(await s.funnel("s1", range, twice)).toEqual([2, 1]);
  });
});

describe("loadFunnelReport", () => {
  const funnel: Funnel = { id: "f1", siteId: "s1", name: "Signup", steps, createdAt: now };

  it("adds share of first step, drop-off and overall conversion", async () => {
    const report = await loadFunnelReport({ funnel: async () => [10, 4, 1] }, funnel, "s1", range);
    expect(report.steps.map(({ visitors, ofFirst, dropped }) => ({ visitors, ofFirst, dropped }))).toEqual([
      { visitors: 10, ofFirst: 1, dropped: 0 },
      { visitors: 4, ofFirst: 0.4, dropped: 6 },
      { visitors: 1, ofFirst: 0.1, dropped: 3 },
    ]);
    expect(report.conversion).toBe(0.1);
  });

  it("has no rates when nobody entered", async () => {
    const report = await loadFunnelReport({ funnel: async () => [0, 0, 0] }, funnel, "s1", range);
    expect(report.conversion).toBeNull();
    expect(report.steps[1]!.ofFirst).toBeNull();
  });
});

describe("parseFunnelInput", () => {
  const goal = (id: string, kind: "page" | "event", match: string): Goal => ({ id, siteId: "s1", kind, match, name: `Goal ${id}`, createdAt: now });
  const goals = [goal("g1", "page", "/pricing"), goal("g2", "event", "signup"), goal("g3", "page", "/docs/**")];

  it("copies steps from goals in the given order and skips empty selects", () => {
    expect(parseFunnelInput({ name: " Signup ", goalIds: ["g1", "", "g2"] }, goals)).toEqual({
      ok: true,
      value: {
        name: "Signup",
        steps: [
          { kind: "page", match: "/pricing", name: "Goal g1" },
          { kind: "event", match: "signup", name: "Goal g2" },
        ],
      },
    });
  });

  it.each([
    [{ name: "", goalIds: ["g1", "g2"] }, "name"],
    [{ name: "x".repeat(81), goalIds: ["g1", "g2"] }, "at most 80"],
    [{ name: "F", goalIds: ["g1"] }, "at least 2"],
    [{ name: "F", goalIds: ["g1", "g2", "g1", "g2", "g1", "g2", "g1", "g2", "g1"] }, "at most 8"],
    [{ name: "F", goalIds: ["g1", "other-site"] }, "no longer a goal"],
    [{ name: "F", goalIds: ["g1", "g1"] }, "two steps in a row"],
  ])("rejects %j", (input, message) => {
    const r = parseFunnelInput(input, goals);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain(message);
  });
});

describe("funnel stores", () => {
  it("memory: creates, rejects duplicate names and the limit, deletes per site", async () => {
    let id = 0;
    const s = new MemoryFunnelStore([], () => now, () => `f${++id}`);
    const created = await s.create("s1", { name: "A", steps });
    expect(created).toMatchObject({ ok: true, funnel: { id: "f1", siteId: "s1", name: "A" } });
    expect(await s.create("s1", { name: "A", steps })).toEqual({ ok: false, error: "duplicate" });
    for (let i = 1; i < MAX_FUNNELS_PER_SITE; i++) await s.create("s1", { name: `F${i}`, steps });
    expect(await s.create("s1", { name: "one more", steps })).toEqual({ ok: false, error: "limit" });
    expect(await s.delete("s2", "f1")).toBe(false);
    expect(await s.delete("s1", "f1")).toBe(true);
    // Stored steps are copies, so callers cannot mutate them.
    const [first] = await s.list("s1");
    first!.steps[0]!.name = "changed";
    expect((await s.list("s1"))[0]!.steps[0]!.name).toBe("Pricing");
  });

  it("postgres: stores steps as one jsonb parameter and maps rows", async () => {
    const calls: { text: string; values?: unknown[] }[] = [];
    const row = { id: "f1", site_id: "s1", name: "A", steps, created_at: now };
    const db: SqlClient = {
      query: async <R extends object>(text: string, values?: unknown[]) => {
        calls.push({ text, values });
        return { rows: [row] as unknown as R[], rowCount: 1 };
      },
    };
    const r = await new PostgresFunnelStore(db, () => "f1").create("s1", { name: "A", steps });
    expect(r).toEqual({ ok: true, funnel: { id: "f1", siteId: "s1", name: "A", steps, createdAt: now } });
    expect(calls[0]!.text).toContain("$4::jsonb");
    expect(JSON.parse(calls[0]!.values![3] as string)).toEqual(steps);
    expect(calls[0]!.values![4]).toBe(MAX_FUNNELS_PER_SITE);
  });
});

describe("withDemoFunnels", () => {
  it("seeds each site once, on first list", async () => {
    const store = withDemoFunnels(new MemoryFunnelStore(), [{ name: "Demo", steps }]);
    const [f] = await store.list("s1");
    expect(f!.name).toBe("Demo");
    await store.delete("s1", f!.id);
    expect(await store.list("s1")).toEqual([]);
    expect(await store.list("s2")).toHaveLength(1);
  });
});
