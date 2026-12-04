import { describe, expect, it } from "vitest";
import { demoLiveEvents } from "./demo";
import { MemoryRealtime } from "./memory";

const now = new Date("2026-12-04T10:30:20Z");

describe("demoLiveEvents", () => {
  it("is stable across polls: earlier events do not change as time moves on", () => {
    const a = demoLiveEvents("demo", now);
    const later = new Date(now.getTime() + 5_000);
    const b = demoLiveEvents("demo", later).filter((e) => Date.parse(e.ts) <= now.getTime());
    expect(b).toEqual(a);
  });

  it("never returns events after now and has live activity", async () => {
    const events = demoLiveEvents("demo", now);
    expect(events.every((e) => Date.parse(e.ts) <= now.getTime())).toBe(true);
    const s = await new MemoryRealtime(demoLiveEvents).snapshot("demo", now);
    expect(s.visitors).toBeGreaterThan(0);
    expect(s.feed.length).toBeGreaterThan(0);
    expect(s.feed.some((e) => e.type === "event")).toBe(true);
  });
});
