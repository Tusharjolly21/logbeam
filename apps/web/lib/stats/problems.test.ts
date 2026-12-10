import { describe, expect, it } from "vitest";
import { resolveRange } from "../range";
import { demoEvents } from "./demo";
import { MemoryStats, type StoredEvent } from "./memory";
import { leftRate, problemKey, problemsReport, type ProblemGroup } from "./problems";

const g = (over: Partial<ProblemGroup>): ProblemGroup => ({ name: "lb:not_found", path: "/", key: "", detail: "", count: 1, visitors: 1, clicks: 0, last: "2026-12-09T10:00:00Z", ...over });

describe("problemsReport", () => {
  it("ranks broken pages by hits, with their top sources", () => {
    const r = problemsReport(
      [
        g({ path: "/old", key: "google.com", count: 5, last: "2026-12-08T10:00:00Z" }),
        g({ path: "/old", key: "/blog", count: 7, last: "2026-12-09T10:00:00Z" }),
        g({ path: "/old", key: "", count: 1 }),
        g({ path: "/old", key: "reddit.com", count: 1 }),
        g({ path: "/gone", key: "/about", count: 2 }),
      ],
      10,
    );
    expect(r.notFound.hits).toBe(16);
    expect(r.notFound.pages.map((p) => p.path)).toEqual(["/old", "/gone"]);
    expect(r.notFound.pages[0]).toEqual({
      path: "/old",
      hits: 14,
      last: "2026-12-09T10:00:00Z",
      sources: [
        { from: "/blog", hits: 7 },
        { from: "google.com", hits: 5 },
        { from: "", hits: 1 },
      ],
    });
  });

  it("ranks rage click spots by bursts, then clicks", () => {
    const r = problemsReport(
      [
        g({ name: "lb:rage_click", path: "/pricing", key: 'button "Buy"', count: 3, clicks: 12, visitors: 2 }),
        g({ name: "lb:rage_click", path: "/", key: "img.hero", count: 3, clicks: 15, visitors: 3 }),
        g({ name: "lb:rage_click", path: "/docs", key: 'button "Copy"', count: 1, clicks: 4 }),
      ],
      2,
    );
    expect(r.rage.bursts).toBe(7);
    expect(r.rage.spots).toEqual([
      { path: "/", target: "img.hero", bursts: 3, clicks: 15, visitors: 3 },
      { path: "/pricing", target: 'button "Buy"', bursts: 3, clicks: 12, visitors: 2 },
    ]);
  });

  it("counts a form left then sent once, as sent", () => {
    const r = problemsReport(
      [
        g({ name: "lb:form_left", path: "/signup", key: "#signup", detail: "password", count: 4 }),
        g({ name: "lb:form_left", path: "/signup", key: "#signup", detail: "email", count: 2 }),
        g({ name: "lb:form_sent", path: "/signup", key: "#signup", count: 8 }),
        g({ name: "lb:form_sent", path: "/signup", key: "#signup", detail: "1", count: 1 }),
        g({ name: "lb:form_sent", path: "/", key: "#newsletter", count: 3 }),
      ],
      10,
    );
    expect(r.forms.forms).toEqual([
      { path: "/signup", form: "#signup", sent: 9, left: 5, started: 14, stoppedAt: { field: "password", count: 4 } },
      { path: "/", form: "#newsletter", sent: 3, left: 0, started: 3, stoppedAt: null },
    ]);
    expect(r.forms).toMatchObject({ started: 17, left: 5 });
    expect(leftRate(r.forms.forms[0]!)).toBeCloseTo(5 / 14);
    expect(leftRate({ started: 0, left: 0 })).toBeNull();
  });

  it("is empty without problems", () => {
    expect(problemsReport([], 10)).toEqual({ notFound: { hits: 0, pages: [] }, rage: { bursts: 0, spots: [] }, forms: { started: 0, left: 0, forms: [] } });
  });
});

describe("problemKey", () => {
  it("reads what each event is about", () => {
    expect(problemKey("lb:not_found", { from: "google.com" })).toEqual({ key: "google.com", detail: "", clicks: 0 });
    expect(problemKey("lb:not_found", {})).toEqual({ key: "", detail: "", clicks: 0 });
    expect(problemKey("lb:rage_click", { target: "a", clicks: 5 })).toEqual({ key: "a", detail: "", clicks: 5 });
    expect(problemKey("lb:form_left", { form: "#f", field: "email" })).toEqual({ key: "#f", detail: "email", clicks: 0 });
    expect(problemKey("lb:form_sent", { form: "#f", returned: true })).toEqual({ key: "#f", detail: "1", clicks: 0 });
  });
});

describe("MemoryStats.problemGroups", () => {
  const base = { site_id: "s", host: "acme.com", referrer: "", utm: {}, country: "", device: "", browser: "", os: "", type: "problem" };
  const ev = (id: string, visitor: string, name: string, path: string, props: object, ts = "2026-12-09T10:00:00.250Z"): StoredEvent => ({ ...base, event_id: id, visitor_id: visitor, ts, name, path, props: JSON.stringify(props) });
  const range = resolveRange({ range: "7d" }, new Date("2026-12-10T00:00:00Z"));

  it("groups each event once, with distinct visitors and clicks", async () => {
    const store = new MemoryStats([
      ev("1", "a", "lb:rage_click", "/p", { target: "b", clicks: 4 }),
      ev("1", "a", "lb:rage_click", "/p", { target: "b", clicks: 4 }), // a retried batch
      ev("2", "a", "lb:rage_click", "/p", { target: "b", clicks: 3 }, "2026-12-09T11:00:00.900Z"),
      ev("3", "b", "lb:rage_click", "/p", { target: "b", clicks: 5 }),
      { ...ev("4", "c", "scroll_depth", "/p", { depth: 50 }), type: "scroll" },
    ]);
    expect(await store.problemGroups("s", range)).toEqual([{ name: "lb:rage_click", path: "/p", key: "b", detail: "", count: 3, visitors: 2, clicks: 12, last: "2026-12-09T11:00:00Z" }]);
  });

  it("gives the demo site something in every list", async () => {
    const now = new Date("2026-12-04T15:30:00Z");
    const store = new MemoryStats(demoEvents("demo", now));
    const r = problemsReport(await store.problemGroups("demo", resolveRange({ range: "30d" }, now)), 10);
    expect(r.notFound.pages.length).toBeGreaterThan(0);
    expect(r.rage.spots[0]?.path).toBe("/pricing");
    expect(r.forms.forms[0]).toMatchObject({ form: "#signup", stoppedAt: { field: "password" } });
  });
});
