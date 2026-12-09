import { describe, expect, it } from "vitest";
import type { ClickHouseClient } from "@clickhouse/client-web";
import { CachedVisitorContext, DemoVisitorContext, withVisitorContext, type VisitorContextSource } from "./context";
import { ClickHouseVisitorContext } from "./context-clickhouse";
import type { LiveEvent, RealtimeSnapshot, RealtimeSource, VisitorContext } from "./types";

const now = new Date("2026-12-09T10:00:00Z");
const ev = (id: string, visitorId: string): LiveEvent => ({
  id, ts: now.toISOString(), type: "pageview", name: "", path: "/", referrer: "", country: "US", device: "desktop", browser: "Chrome", visitor: "Teal Fox", visitorId,
});
const snapshot = (feed: LiveEvent[]): RealtimeSnapshot => ({ now: now.toISOString(), windowMinutes: 5, visitors: 0, pageviews: 0, pages: [], countries: [], minutes: [], feed });
const source = (feed: LiveEvent[]): RealtimeSource => ({ snapshot: async () => snapshot(feed) });

function counting(answer: (ids: readonly string[]) => Map<string, VisitorContext>) {
  const asked: string[][] = [];
  const ctx: VisitorContextSource = {
    lookup: async (_s, ids) => {
      asked.push([...ids]);
      return answer(ids);
    },
  };
  return { ctx, asked };
}

describe("withVisitorContext", () => {
  it("adds each visitor's person and visits to their feed events, asking once per visitor", async () => {
    const { ctx, asked } = counting(() => new Map([["a", { visits: 3, person: { id: "u1", name: "Ada" } }]]));
    const snap = await withVisitorContext(source([ev("1", "a"), ev("2", "b"), ev("3", "a")]), ctx).snapshot("s", now);
    expect(asked).toEqual([["a", "b"]]);
    expect(snap.feed.map((e) => [e.id, e.visits, e.person?.name])).toEqual([
      ["1", 3, "Ada"],
      ["2", undefined, undefined],
      ["3", 3, "Ada"],
    ]);
  });

  it("still returns the snapshot when the lookup fails", async () => {
    const failing: VisitorContextSource = { lookup: async () => Promise.reject(new Error("down")) };
    const snap = await withVisitorContext(source([ev("1", "a")]), failing).snapshot("s", now);
    expect(snap.feed[0]!.visits).toBeUndefined();
  });
});

describe("CachedVisitorContext", () => {
  it("only asks about visitors it has not seen lately", async () => {
    const { ctx, asked } = counting((ids) => new Map(ids.map((id) => [id, { visits: 2 }])));
    const cached = new CachedVisitorContext(ctx, 60_000);
    await cached.lookup("s", ["a", "b"], now);
    const second = await cached.lookup("s", ["a", "c"], new Date(now.getTime() + 30_000));
    await cached.lookup("s", ["a"], new Date(now.getTime() + 61_000));
    expect(asked).toEqual([["a", "b"], ["c"], ["a"]]);
    expect(second.get("a")).toEqual({ visits: 2 });
  });
});

describe("DemoVisitorContext", () => {
  it("is stable and only names people from the sample list", async () => {
    const people = [{ id: "u_1", name: "Elena Osei" }];
    const demo = new DemoVisitorContext(async () => people);
    const ids = Array.from({ length: 200 }, (_, i) => `v${i}`);
    const a = await demo.lookup("s", ids);
    const b = await demo.lookup("s", ids);
    expect([...a]).toEqual([...b]);
    const named = [...a.values()].filter((c) => c.person);
    expect(named.length).toBeGreaterThan(0);
    for (const c of named) expect(c.person).toEqual(people[0]);
    expect([...a.values()].some((c) => (c.visits ?? 0) > 1)).toBe(true);
  });
});

describe("ClickHouseVisitorContext", () => {
  it("counts visits and names signed-in visitors with bound parameters", async () => {
    const calls: { query: string; query_params: Record<string, unknown> }[] = [];
    const client = {
      query: async (args: { query: string; query_params: Record<string, unknown> }) => {
        calls.push(args);
        const rows = args.query.includes("uniqExact(session_id)")
          ? [{ visitor_id: "a", visits: "4" }]
          : args.query.includes("argMinMerge(person)")
            ? [{ visitor_id: "a", person_id: "u1" }, { visitor_id: "b", person_id: "" }]
            : [{ person_id: "u1", key: "name", current: '"Ada Lovelace"' }];
        return { json: async () => rows };
      },
    } as unknown as ClickHouseClient;
    const out = await new ClickHouseVisitorContext(client).lookup("s'x", ["a", "b"], now);
    expect(out.get("a")).toEqual({ visits: 4, person: { id: "u1", name: "Ada Lovelace" } });
    expect(out.get("b")).toBeUndefined();
    expect(calls).toHaveLength(3);
    for (const c of calls) {
      expect(c.query).toContain("site_id = {site:String}");
      expect(c.query_params.site).toBe("s'x");
    }
    expect(calls[0]!.query_params.since).toBe("2026-11-09 10:00:00.000");
  });
});
