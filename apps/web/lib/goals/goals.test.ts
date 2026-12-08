import { describe, expect, it } from "vitest";
import { resolveRange } from "../range";
import { MemoryStats, type StoredEvent } from "../stats/memory";
import { MemoryGoalStore } from "./memory-store";
import { withDemoGoals } from "./demo";
import { pathMatches, pathPatternToRegex } from "./pattern";
import { PostgresGoalStore, type SqlClient } from "./postgres-store";
import { loadGoalsReport } from "./report";
import { MAX_GOALS_PER_SITE, type Goal } from "./types";
import { parseGoalInput } from "./validate";

describe("path patterns", () => {
  it.each([
    ["/pricing", "/pricing", true],
    ["/pricing", "/pricing/", false],
    ["/pricing", "/pricingx", false],
    ["/blog/*", "/blog/a", true],
    ["/blog/*", "/blog/", true],
    ["/blog/*", "/blog/a/b", false],
    ["/docs/**", "/docs/a/b", true],
    ["/docs/**", "/docs", false],
    ["/*/settings", "/acme/settings", true],
    ["/a.b", "/axb", false],
    ["/a+(b)", "/a+(b)", true],
  ])("%s matches %s: %s", (pattern, path, expected) => {
    expect(pathMatches(pattern, path)).toBe(expected);
  });

  it("escapes regex syntax and anchors the expression", () => {
    expect(pathPatternToRegex("/a.b/*/c/**")).toBe("^/a\\.b/[^/]*/c/.*$");
  });
});

describe("parseGoalInput", () => {
  it("accepts page patterns and event names, with default names", () => {
    expect(parseGoalInput({ kind: "page", match: " /blog/* ", name: "" })).toEqual({ ok: true, value: { kind: "page", match: "/blog/*", name: "Visit /blog/*" } });
    expect(parseGoalInput({ kind: "event", match: "signup", name: "Sign up" })).toEqual({ ok: true, value: { kind: "event", match: "signup", name: "Sign up" } });
    expect(parseGoalInput({ kind: "event", match: "checkout.completed" })).toMatchObject({ ok: true, value: { name: "checkout.completed" } });
  });

  it.each([
    [{ kind: "page", match: "pricing" }, "starts with /"],
    [{ kind: "page", match: "/a b" }, "without spaces"],
    [{ kind: "page", match: "/a?x=1" }, "query string"],
    [{ kind: "page", match: "/***" }, "wildcards"],
    [{ kind: "page", match: `/${"a".repeat(200)}` }, "at most 200"],
    [{ kind: "event", match: "1bad" }, "start with a letter"],
    [{ kind: "event", match: "page_view" }, "reserved"],
    [{ kind: "event", match: "ok", name: "n".repeat(81) }, "at most 80"],
    [{ kind: "other", match: "/x" }, "Choose"],
    [{}, "Choose"],
  ])("rejects %j", (input, message) => {
    const r = parseGoalInput(input);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain(message);
  });
});

describe("MemoryGoalStore", () => {
  const at = new Date("2026-12-01T00:00:00Z");
  let n = 0;
  const store = () => new MemoryGoalStore([], () => at, () => `g${++n}`);

  it("creates, lists per site, and deletes only the site's own goals", async () => {
    const s = store();
    const a = await s.create("s1", { kind: "page", match: "/pricing", name: "Pricing" });
    await s.create("s2", { kind: "page", match: "/pricing", name: "Pricing" });
    expect(a.ok).toBe(true);
    const id = a.ok ? a.goal.id : "";
    expect((await s.list("s1")).map((g) => g.name)).toEqual(["Pricing"]);
    expect(await s.delete("s2", id)).toBe(false);
    expect(await s.delete("s1", id)).toBe(true);
    expect(await s.list("s1")).toEqual([]);
    expect(await s.list("s2")).toHaveLength(1);
  });

  it("rejects duplicates and enforces the per-site limit", async () => {
    const s = store();
    await s.create("s1", { kind: "event", match: "signup", name: "a" });
    expect(await s.create("s1", { kind: "event", match: "signup", name: "b" })).toEqual({ ok: false, error: "duplicate" });
    expect((await s.create("s1", { kind: "page", match: "signup", name: "c" })).ok).toBe(true);
    for (let i = 0; i < MAX_GOALS_PER_SITE - 2; i++) await s.create("s1", { kind: "page", match: `/p${i}`, name: "p" });
    expect(await s.create("s1", { kind: "page", match: "/one-more", name: "x" })).toEqual({ ok: false, error: "limit" });
  });
});

describe("PostgresGoalStore", () => {
  function fakeDb(results: { rows: object[]; rowCount?: number }[]) {
    const calls: { text: string; values?: unknown[] }[] = [];
    const db: SqlClient = {
      query: async <R extends object>(text: string, values?: unknown[]) => {
        calls.push({ text, values });
        const r = results.shift() ?? { rows: [] };
        return { rows: r.rows as R[], rowCount: r.rowCount ?? r.rows.length };
      },
    };
    return { db, calls };
  }
  const row = { id: "g1", site_id: "s1", kind: "page", match: "/x", name: "X", created_at: new Date("2026-12-01T00:00:00Z") };

  it("maps rows and passes values as parameters", async () => {
    const { db, calls } = fakeDb([{ rows: [row] }]);
    expect(await new PostgresGoalStore(db).list("s1'")).toEqual([
      { id: "g1", siteId: "s1", kind: "page", match: "/x", name: "X", createdAt: row.created_at },
    ]);
    expect(calls[0]!.values).toEqual(["s1'"]);
    expect(calls[0]!.text).not.toContain("s1'");
  });

  it("creates with the limit in the same statement", async () => {
    const { db, calls } = fakeDb([{ rows: [row] }]);
    const r = await new PostgresGoalStore(db, () => "g1").create("s1", { kind: "page", match: "/x", name: "X" });
    expect(r).toMatchObject({ ok: true, goal: { id: "g1" } });
    expect(calls[0]!.text).toContain("ON CONFLICT (site_id, kind, match) DO NOTHING");
    expect(calls[0]!.values).toEqual(["g1", "s1", "page", "/x", "X", MAX_GOALS_PER_SITE]);
  });

  it("tells a duplicate from the limit when nothing was inserted", async () => {
    expect(await new PostgresGoalStore(fakeDb([{ rows: [] }, { rows: [{ n: 1 }] }]).db).create("s1", { kind: "page", match: "/x", name: "X" })).toEqual({
      ok: false,
      error: "duplicate",
    });
    expect(await new PostgresGoalStore(fakeDb([{ rows: [] }, { rows: [] }]).db).create("s1", { kind: "page", match: "/x", name: "X" })).toEqual({
      ok: false,
      error: "limit",
    });
  });

  it("deletes scoped to the site", async () => {
    const { db, calls } = fakeDb([{ rows: [], rowCount: 1 }]);
    expect(await new PostgresGoalStore(db).delete("s1", "g1")).toBe(true);
    expect(calls[0]!.text).toContain("WHERE site_id = $1 AND id = $2");
  });
});

describe("loadGoalsReport", () => {
  const now = new Date("2026-12-04T15:30:00Z");
  const range = resolveRange({ range: "7d" }, now);
  let n = 0;
  const e = (visitor: string, path: string, extra: Partial<StoredEvent> = {}): StoredEvent => ({
    event_id: `e${++n}`,
    site_id: "s1",
    ts: "2026-12-03T10:00:00Z",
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
  const stats = new MemoryStats([
    e("a", "/"),
    e("a", "/pricing"),
    e("a", "/pricing"),
    e("b", "/"),
    e("b", "/blog/x"),
    e("c", "/"),
    e("d", "/"),
    e("a", "/signup", { type: "event", name: "signup" }),
    e("a", "/signup", { type: "event", name: "signup", ts: "2026-12-04T10:00:00Z" }), // next day: counted again
  ]);
  const goal = (id: string, kind: "page" | "event", match: string): Goal => ({ id, siteId: "s1", kind, match, name: id, createdAt: now });

  it("counts converting visitors, conversions and rate per goal", async () => {
    const r = await loadGoalsReport(stats, [goal("pricing", "page", "/pricing"), goal("blog", "page", "/blog/*"), goal("signup", "event", "signup"), goal("none", "page", "/nope")], "s1", range);
    expect(r.totalVisitors).toBe(4);
    expect(r.rows.map(({ id, visitors, conversions, rate }) => ({ id, visitors, conversions, rate }))).toEqual([
      { id: "pricing", visitors: 1, conversions: 2, rate: 0.25 },
      { id: "blog", visitors: 1, conversions: 1, rate: 0.25 },
      // Visitor a on Dec 4 only sent an event: 2 converting visitor-days over 4 page view visitors.
      { id: "signup", visitors: 2, conversions: 2, rate: 0.5 },
      { id: "none", visitors: 0, conversions: 0, rate: 0 },
    ]);
  });

  it("has no rate without visitors and no query results without goals", async () => {
    const empty = await loadGoalsReport(new MemoryStats([]), [goal("x", "page", "/")], "s1", range);
    expect(empty.rows[0]!.rate).toBeNull();
    expect((await loadGoalsReport(stats, [], "s1", range)).rows).toEqual([]);
  });
});

describe("withDemoGoals", () => {
  it("seeds each site once, on its first list, and passes writes through", async () => {
    let id = 0;
    const store = withDemoGoals(new MemoryGoalStore([], () => new Date(), () => `g${++id}`), [
      { kind: "page", match: "/pricing", name: "Pricing" },
      { kind: "event", match: "signup", name: "Signup" },
    ]);
    expect((await store.list("s1")).map((g) => g.name)).toEqual(["Pricing", "Signup"]);
    const first = (await store.list("s1"))[0]!;
    expect(await store.delete("s1", first.id)).toBe(true);
    expect((await store.list("s1")).map((g) => g.name)).toEqual(["Signup"]); // not re-seeded
    expect(await store.list("s2")).toHaveLength(2);
  });

  it("gives lists that arrive together the whole seed", async () => {
    const store = withDemoGoals(new MemoryGoalStore(), [
      { kind: "page", match: "/pricing", name: "Pricing" },
      { kind: "event", match: "signup", name: "Signup" },
    ]);
    const [a, b] = await Promise.all([store.list("s1"), store.list("s1")]);
    expect(a).toHaveLength(2);
    expect(b).toHaveLength(2);
  });
});
