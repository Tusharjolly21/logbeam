import { describe, expect, it } from "vitest";
import { demoEvents, demoHistoryStart } from "../stats/demo";
import { demoEventPresence } from "./demo";

describe("demoEventPresence", () => {
  const now = new Date("2026-12-10T08:30:00Z");

  it("started counting when the sample history starts, not a minute ago", async () => {
    const first = await demoEventPresence(() => now).firstEventAt("site");
    expect(first).toEqual(new Date("2026-09-12T00:00:00Z"));
    expect(first).toEqual(demoHistoryStart(now));
  });

  it("starts no later than the sample data's oldest event", async () => {
    const oldest = Math.min(...demoEvents("site", now).map((e) => Date.parse(e.ts)));
    expect(demoHistoryStart(now).getTime()).toBeLessThanOrEqual(oldest);
  });

  it("was last seen in the live sample events", async () => {
    const last = await demoEventPresence(() => now).lastEventAt("site");
    expect(last!.getTime()).toBeLessThanOrEqual(now.getTime());
    expect(now.getTime() - last!.getTime()).toBeLessThan(3_600_000);
  });
});
