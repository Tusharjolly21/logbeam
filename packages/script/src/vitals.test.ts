import { describe, expect, it } from "vitest";
import { createLogBeam, createVitalsCollector, observeVitals, trackVitals, type PerfEntry, type VitalsEnv } from "./index";
import { fakeEnv } from "./testing";

describe("createVitalsCollector", () => {
  it("reports nothing before any measurement", () => {
    expect(createVitalsCollector().report()).toBeNull();
  });

  it("keeps the last largest paint, the first contentful paint and the first byte", () => {
    const c = createVitalsCollector();
    c.paint({ name: "first-paint", startTime: 300 });
    c.paint({ name: "first-contentful-paint", startTime: 410.4 });
    c.largestPaint({ startTime: 800 });
    c.largestPaint({ startTime: 1912.6 });
    c.responseStart(120.2);
    expect(c.report()).toEqual({ lcp: 1913, cls: 0, fcp: 410, ttfb: 120 });
  });

  it("ignores paints of a page loaded in the background", () => {
    const c = createVitalsCollector(0);
    c.paint({ name: "first-contentful-paint", startTime: 400 });
    c.largestPaint({ startTime: 900 });
    c.responseStart(90);
    expect(c.report()).toEqual({ ttfb: 90 });
  });

  it("takes the largest layout shift window, skipping shifts after input", () => {
    const c = createVitalsCollector();
    const shift = (startTime: number, value: number, hadRecentInput = false) => c.layoutShift({ startTime, value, hadRecentInput });
    // Window 1: 0.1 + 0.05 (under 1 s apart).
    shift(1000, 0.1);
    shift(1500, 0.05);
    shift(1600, 0.5, true); // right after a click: ignored
    // Window 2 starts after a 1 s gap: 0.08 + 0.09 = 0.17, the largest.
    shift(3000, 0.08);
    shift(3900, 0.09);
    // Window 3: shifts under 1 s apart, but a window ends after 5 s: six shifts make 0.15, the seventh starts anew.
    for (let t = 10_000; t <= 15_400; t += 900) shift(t, 0.025);
    expect(c.report()?.cls).toBe(0.17);
  });

  it("uses the slowest interaction, or the 98th percentile from 50 on", () => {
    const c = createVitalsCollector();
    c.firstInputDelay({ startTime: 0, duration: 16 });
    expect(c.report()?.inp).toBe(16);
    // Two entries of one interaction (keydown, keyup): the longer counts.
    c.interaction({ startTime: 0, duration: 80, interactionId: 1 });
    c.interaction({ startTime: 0, duration: 120, interactionId: 1 });
    c.interaction({ startTime: 0, duration: 300, interactionId: 2 });
    c.interaction({ startTime: 0, duration: 999 }); // no interaction id: hover, scroll
    expect(c.report()?.inp).toBe(300);
    for (let i = 3; i <= 60; i++) c.interaction({ startTime: 0, duration: 50, interactionId: i });
    // 60 interactions: index floor(60 / 50) = 1 of the slowest-first list, so 120.
    expect(c.report()?.inp).toBe(120);
  });
});

function fakeVitalsEnv({ hidden = false, ttfb = 95 as number | null } = {}) {
  const observers = new Map<string, (e: PerfEntry) => void>();
  const pending = new Map<string, PerfEntry[]>();
  let leave = () => {};
  const env: VitalsEnv = {
    observe(type, onEntry) {
      if (type === "first-input") return undefined; // unsupported here
      observers.set(type, onEntry);
      return () => (pending.get(type) ?? []).splice(0).forEach(onEntry);
    },
    responseStart: () => ttfb ?? undefined,
    hidden: () => hidden,
    onLeave: (fn) => (leave = fn),
  };
  return {
    env,
    emit: (type: string, e: PerfEntry) => observers.get(type)!(e),
    queue: (type: string, e: PerfEntry) => pending.set(type, [...(pending.get(type) ?? []), e]),
    leave: () => leave(),
  };
}

describe("observeVitals", () => {
  it("reports once on leaving, with entries the observers still held", () => {
    const f = fakeVitalsEnv();
    const reports: unknown[] = [];
    observeVitals((v) => reports.push(v), f.env);
    f.emit("paint", { name: "first-contentful-paint", startTime: 500 });
    f.queue("largest-contentful-paint", { startTime: 1400 });
    f.leave();
    f.leave();
    expect(reports).toEqual([{ lcp: 1400, cls: 0, fcp: 500, ttfb: 95 }]);
  });

  it("sends nothing when nothing was measured", () => {
    const f = fakeVitalsEnv({ ttfb: null });
    const reports: unknown[] = [];
    observeVitals((v) => reports.push(v), f.env);
    f.leave();
    expect(reports).toEqual([]);
  });
});

describe("trackVitals", () => {
  it("sends the web_vitals event through the tracker", () => {
    const { env, events } = fakeEnv();
    const lb = createLogBeam({ projectKey: "k", env });
    const f = fakeVitalsEnv();
    trackVitals(lb, f.env);
    f.emit("largest-contentful-paint", { startTime: 2100 });
    f.leave();
    lb.flush(true);
    expect(events()).toMatchObject([{ type: "event", name: "web_vitals", url: "https://example.com/pricing", props: { lcp: 2100, ttfb: 95 } }]);
  });

  it("respects Do Not Track like any event", () => {
    const { env, events } = fakeEnv(true);
    const lb = createLogBeam({ projectKey: "k", env });
    const f = fakeVitalsEnv();
    trackVitals(lb, f.env);
    f.leave();
    lb.flush(true);
    expect(events()).toEqual([]);
  });
});
