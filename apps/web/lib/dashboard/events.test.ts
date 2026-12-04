import { describe, expect, it } from "vitest";
import { resolveRange } from "../range";
import { MemoryStats, type StoredEvent } from "../stats/memory";
import { loadEventsReport } from "./events";

const now = new Date("2026-12-04T15:30:00Z");
const range = resolveRange({ range: "7d" }, now);
let n = 0;
const custom = (name: string, props: Record<string, unknown>, visitor = `v${n}`): StoredEvent => ({
  event_id: `e${++n}`,
  site_id: "s1",
  ts: "2026-12-03T10:00:00Z",
  type: "event",
  name,
  host: "example.com",
  path: "/",
  referrer: "",
  utm: {},
  country: "",
  device: "",
  browser: "",
  os: "",
  visitor_id: visitor,
  props: JSON.stringify(props),
});

const store = new MemoryStats([
  custom("signup", { plan: "pro", method: "google" }),
  custom("signup", { plan: "free", method: "email" }),
  custom("signup", { plan: "free" }),
  custom("cta_click", {}),
]);

describe("loadEventsReport", () => {
  it("lists event names when no event is selected", async () => {
    const r = await loadEventsReport(store, "s1", range, {});
    expect(r).toEqual({
      kind: "names",
      rows: [
        { key: "signup", events: 3, visitors: 3 },
        { key: "cta_click", events: 1, visitors: 1 },
      ],
    });
  });

  it("drills into the most frequent property by default", async () => {
    const r = await loadEventsReport(store, "s1", range, { event: "signup" });
    expect(r).toMatchObject({ kind: "properties", name: "signup", keys: ["plan", "method"], prop: "plan" });
    expect(r.rows[0]).toEqual({ key: "free", events: 2, visitors: 2 });
  });

  it("uses the selected property, and falls back when it does not exist", async () => {
    expect(await loadEventsReport(store, "s1", range, { event: "signup", prop: "method" })).toMatchObject({ prop: "method" });
    expect(await loadEventsReport(store, "s1", range, { event: "signup", prop: "nope" })).toMatchObject({ prop: "plan" });
  });

  it("handles events without properties and ignores over-long names", async () => {
    expect(await loadEventsReport(store, "s1", range, { event: "cta_click" })).toEqual({ kind: "properties", name: "cta_click", keys: [], prop: null, rows: [] });
    expect(await loadEventsReport(store, "s1", range, { event: "x".repeat(101) })).toMatchObject({ kind: "names" });
    expect(await loadEventsReport(store, "s1", range, { event: "  " })).toMatchObject({ kind: "names" });
  });
});
