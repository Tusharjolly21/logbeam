import { describe, expect, it } from "vitest";
import { resolveRange } from "../range";
import { filterFor, filterKey, FILTER_PARAMS, filterPatch, isFilterParam, matchesFilter, MAX_FILTERS, parseFilters, PROP, type Filter } from "./filters";
import { MemoryStats, type StoredEvent } from "./memory";

const now = new Date("2026-12-04T15:30:00Z");
let n = 0;
const pv = (ts: string, visitor: string, path: string, referrer = "", extra: Partial<StoredEvent> = {}): StoredEvent => ({
  event_id: `id-${++n}`,
  site_id: "s1",
  ts,
  type: "pageview",
  name: "page_view",
  host: "example.com",
  path,
  referrer,
  utm: {},
  country: "IN",
  device: "desktop",
  browser: "Chrome",
  os: "macOS",
  visitor_id: visitor,
  props: "{}",
  ...extra,
});

describe("parseFilters", () => {
  it("reads f_<dimension> params in dimension order and maps (none) to the empty value", () => {
    expect(parseFilters({ f_country: "IN", f_page: "/pricing", f_source: "(none)", range: "7d" })).toEqual([
      { dimension: "page", op: "is", value: "/pricing" },
      { dimension: "source", op: "is", value: "" },
      { dimension: "country", op: "is", value: "IN" },
    ]);
  });

  it("ignores unknown dimensions, ai_source, empty and overlong values", () => {
    expect(parseFilters({ f_colour: "red", f_ai_source: "chatgpt.com", f_page: "", f_os: "x".repeat(513) })).toEqual([]);
  });

  it("turns an AI assistant row into a source filter", () => {
    expect(filterFor("ai_source", "chatgpt.com")).toEqual({ dimension: "source", op: "is", value: "chatgpt.com" });
    expect(filterFor("browser", "Safari", "is_not")).toEqual({ dimension: "browser", op: "is_not", value: "Safari" });
  });

  it("reads the operator from the parameter prefix, several per dimension", () => {
    expect(parseFilters({ fn_country: "IN", fc_page: "/blog", fnc_page: "draft", f_page: "/", fn_source: "(none)" })).toEqual([
      { dimension: "page", op: "is", value: "/" },
      { dimension: "page", op: "contains", value: "/blog" },
      { dimension: "page", op: "not_contains", value: "draft" },
      { dimension: "source", op: "is_not", value: "" },
      { dimension: "country", op: "is_not", value: "IN" },
    ]);
  });

  it("takes contains text as typed and ignores blank text", () => {
    expect(parseFilters({ fc_source: "(none)", fnc_page: "   " })).toEqual([{ dimension: "source", op: "contains", value: "(none)" }]);
  });

  it("stops at MAX_FILTERS", () => {
    const query = Object.fromEntries(FILTER_PARAMS.map((p) => [p, "x"]));
    expect(FILTER_PARAMS.length).toBeGreaterThan(MAX_FILTERS);
    expect(parseFilters(query)).toHaveLength(MAX_FILTERS);
  });

  it("builds the query patch of a filter, round-tripping through parseFilters", () => {
    const filters: Filter[] = [
      { dimension: "source", op: "is", value: "" },
      { dimension: "page", op: "contains", value: "/Blog" },
      { dimension: "country", op: "is_not", value: "DE" },
    ];
    const query = Object.assign({}, ...filters.map(filterPatch));
    expect(query).toEqual({ f_source: "(none)", fc_page: "/Blog", fn_country: "DE" });
    expect(parseFilters(query)).toEqual([filters[1], filters[0], filters[2]]);
  });
});

describe("matchesFilter", () => {
  it("compares exactly for is and is not, and ignoring case for contains", () => {
    expect(matchesFilter("/pricing", { dimension: "page", value: "/pricing" })).toBe(true);
    expect(matchesFilter("/pricing", { dimension: "page", op: "is_not", value: "/pricing" })).toBe(false);
    expect(matchesFilter("/Pricing", { dimension: "page", op: "is", value: "/pricing" })).toBe(false);
    expect(matchesFilter("/Blog/Hello", { dimension: "page", op: "contains", value: "blog/h" })).toBe(true);
    expect(matchesFilter("/Blog/Hello", { dimension: "page", op: "not_contains", value: "BLOG" })).toBe(false);
    expect(matchesFilter("", { dimension: "source", op: "not_contains", value: "google" })).toBe(true);
  });
});

describe("MemoryStats with filters", () => {
  const events = [
    // Visit a: google -> / -> /pricing
    pv("2026-12-03T10:00:00Z", "a", "/", "www.google.com"),
    pv("2026-12-03T10:05:00Z", "a", "/pricing", "example.com"),
    // Visit b: x.com -> /docs, from the US on a phone
    pv("2026-12-03T11:00:00Z", "b", "/docs", "x.com", { country: "US", device: "mobile" }),
    // Visit c: direct -> /pricing -> /docs, plus a custom event
    pv("2026-12-04T09:00:00Z", "c", "/pricing"),
    pv("2026-12-04T09:01:00Z", "c", "/docs"),
    pv("2026-12-04T09:02:00Z", "c", "/docs", "", { type: "event", name: "signup" }),
  ];
  const stats = new MemoryStats(events);
  const range = resolveRange({ range: "7d" }, now);

  it("an entry filter keeps whole visits", async () => {
    const f = [{ dimension: "source", value: "www.google.com" }] as const;
    expect(await stats.summary("s1", range, f)).toEqual({ pageviews: 2, visitors: 1 });
    expect(await stats.breakdown("s1", range, "page", 10, f)).toEqual([
      { key: "/", pageviews: 1, visitors: 1 },
      { key: "/pricing", pageviews: 1, visitors: 1 },
    ]);
  });

  it("the empty value matches direct traffic", async () => {
    expect(await stats.summary("s1", range, [{ dimension: "source", value: "" }])).toEqual({ pageviews: 2, visitors: 1 });
  });

  it("a page filter narrows page views but entry breakdowns and engagement see the whole visits", async () => {
    const f = [{ dimension: "page", value: "/pricing" }] as const;
    expect(await stats.summary("s1", range, f)).toEqual({ pageviews: 2, visitors: 2 });
    expect(await stats.breakdown("s1", range, "page", 10, f)).toEqual([{ key: "/pricing", pageviews: 2, visitors: 2 }]);
    // Visits that saw /pricing came from Google and from nowhere; each counts all its page views.
    expect(await stats.breakdown("s1", range, "source", 10, f)).toEqual([
      { key: "", pageviews: 2, visitors: 1 },
      { key: "www.google.com", pageviews: 2, visitors: 1 },
    ]);
    expect(await stats.breakdown("s1", range, "entry_page", 10, f)).toEqual([
      { key: "/", pageviews: 2, visitors: 1 },
      { key: "/pricing", pageviews: 2, visitors: 1 },
    ]);
    expect((await stats.engagement("s1", range, f)).sessions).toBe(2);
    expect((await stats.engagement("s1", range, f)).bounces).toBe(0);
  });

  it("an exit filter matches the last page view of the visit", async () => {
    expect(await stats.summary("s1", range, [{ dimension: "exit_page", value: "/docs" }])).toEqual({ pageviews: 3, visitors: 2 });
  });

  it("several filters must all hold", async () => {
    const f = [
      { dimension: "page", value: "/docs" },
      { dimension: "country", value: "IN" },
    ] as const;
    expect(await stats.summary("s1", range, f)).toEqual({ pageviews: 1, visitors: 1 });
    const series = await stats.series("s1", range, now, f);
    expect(series.at(-1)).toEqual({ t: "2026-12-04T00:00:00.000Z", pageviews: 1, visitors: 1 });
    expect(series.at(-2)).toMatchObject({ pageviews: 0 });
  });

  it("is not on an entry dimension keeps every other visit, direct traffic included", async () => {
    const f = [{ dimension: "source", op: "is_not", value: "www.google.com" }] as const;
    expect(await stats.summary("s1", range, f)).toEqual({ pageviews: 3, visitors: 2 });
    expect((await stats.breakdown("s1", range, "source", 10, f)).map((r) => r.key).sort()).toEqual(["", "x.com"]);
  });

  it("contains on an entry dimension ignores case", async () => {
    expect(await stats.summary("s1", range, [{ dimension: "source", op: "contains", value: "GOOGLE" }])).toEqual({ pageviews: 2, visitors: 1 });
  });

  it("is not on a page keeps visits with another page and counts only those views", async () => {
    const f = [{ dimension: "page", op: "is_not", value: "/pricing" }] as const;
    // a: / (not /pricing); b: /docs; c: /docs. Visit a's /pricing view is not counted.
    expect(await stats.summary("s1", range, f)).toEqual({ pageviews: 3, visitors: 3 });
    expect(await stats.breakdown("s1", range, "page", 10, f)).toEqual([
      { key: "/docs", pageviews: 2, visitors: 2 },
      { key: "/", pageviews: 1, visitors: 1 },
    ]);
  });

  it("does not contain on a page, combined with contains on the same dimension", async () => {
    const f = [
      { dimension: "page", op: "contains", value: "/" },
      { dimension: "page", op: "not_contains", value: "docs" },
    ] as const;
    expect(await stats.breakdown("s1", range, "page", 10, f)).toEqual([
      { key: "/pricing", pageviews: 2, visitors: 2 },
      { key: "/", pageviews: 1, visitors: 1 },
    ]);
  });

  it("a filter nothing matches gives zeros", async () => {
    const f = [{ dimension: "browser", value: "Lynx" }] as const;
    expect(await stats.summary("s1", range, f)).toEqual({ pageviews: 0, visitors: 0 });
    expect(await stats.breakdown("s1", range, "source", 10, f)).toEqual([]);
    expect((await stats.engagement("s1", range, f)).sessions).toBe(0);
  });
});

describe("custom property filters", () => {
  it("parse from f_prop.<name> params after the dimensions, sorted by property and operator", () => {
    const q = { "fn_prop.plan": "free", "f_prop.method": "email", f_country: "IN", "fc_prop.plan": "te", "f_prop.bad name": "x", "f_prop.": "x", "f_prop.ok": "" };
    expect(parseFilters(q)).toEqual([
      { dimension: "country", op: "is", value: "IN" },
      { dimension: PROP, op: "is", property: "method", value: "email" },
      { dimension: PROP, op: "is_not", property: "plan", value: "free" },
      { dimension: PROP, op: "contains", property: "plan", value: "te" },
    ]);
    expect(parseFilters({ "f_prop.plan": "(none)" })).toEqual([{ dimension: PROP, op: "is", property: "plan", value: "" }]);
  });

  it("round-trip through their query patch and are recognized as filter params", () => {
    const f: Filter = { dimension: PROP, op: "not_contains", property: "plan", value: "pro" };
    expect(filterKey(f)).toBe("fnc_prop.plan");
    expect(parseFilters(filterPatch(f))).toEqual([f]);
    expect(isFilterParam("f_prop.plan")).toBe(true);
    expect(isFilterParam("f_prop.no spaces")).toBe(false);
    expect(isFilterParam("f_country")).toBe(true);
    expect(isFilterParam("f_props")).toBe(false);
  });

  it("count toward MAX_FILTERS", () => {
    const q = Object.fromEntries(Array.from({ length: MAX_FILTERS + 5 }, (_, i) => [`f_prop.p${String(i).padStart(2, "0")}`, "x"]));
    expect(parseFilters(q)).toHaveLength(MAX_FILTERS);
  });

  describe("on MemoryStats", () => {
    const ev = (ts: string, visitor: string, props: Record<string, unknown>) => pv(ts, visitor, "/signup", "", { type: "event", name: "signup", props: JSON.stringify(props) });
    const events = [
      pv("2026-12-03T10:00:00Z", "a", "/signup", "www.google.com"),
      ev("2026-12-03T10:01:00Z", "a", { plan: "pro", seats: 3 }),
      pv("2026-12-03T11:00:00Z", "b", "/signup", "x.com"),
      ev("2026-12-03T11:01:00Z", "b", { plan: "free" }),
      pv("2026-12-04T09:00:00Z", "c", "/pricing"),
      // A page view can carry props too.
      pv("2026-12-04T10:00:00Z", "d", "/", "", { props: JSON.stringify({ plan: "team" }) }),
    ];
    const stats = new MemoryStats(events);
    const range = resolveRange({ range: "7d" }, now);
    const prop = (property: string, op: Filter["op"], value: string): Filter[] => [{ dimension: PROP, property, op, value }];
    const sources = async (f: Filter[]) => (await stats.breakdown("s1", range, "source", 10, f)).map((r) => r.key);

    it("keep visits with an event that has the value, and count their page views", async () => {
      expect(await sources(prop("plan", "is", "pro"))).toEqual(["www.google.com"]);
      expect(await stats.summary("s1", range, prop("plan", "is", "pro"))).toEqual({ pageviews: 1, visitors: 1 });
      expect(await sources(prop("plan", "contains", "E"))).toEqual(["", "x.com"].sort());
    });

    it("read numbers as their JSON text, and page view props too", async () => {
      expect(await sources(prop("seats", "is", "3"))).toEqual(["www.google.com"]);
      expect((await stats.summary("s1", range, prop("plan", "is", "team"))).visitors).toBe(1);
    });

    it("negated operators keep visits with no matching event, also visits without the property", async () => {
      expect((await stats.summary("s1", range, prop("plan", "is_not", "pro"))).visitors).toBe(3);
      expect((await stats.summary("s1", range, prop("plan", "not_contains", "e"))).visitors).toBe(2);
    });

    it("combine with dimension filters, never narrowing page views by themselves", async () => {
      const f: Filter[] = [{ dimension: "source", op: "is", value: "x.com" }, ...prop("plan", "is", "free")];
      expect(await stats.summary("s1", range, f)).toEqual({ pageviews: 1, visitors: 1 });
      expect(await stats.summary("s1", range, [{ dimension: "source", op: "is", value: "x.com" }, ...prop("plan", "is", "pro")])).toEqual({ pageviews: 0, visitors: 0 });
    });
  });
});
