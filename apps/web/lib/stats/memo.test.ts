import { describe, expect, it, vi } from "vitest";
import type { DateRange } from "../range";
import { memoizeReads } from "./memo";
import type { StatsSource } from "./types";

const range = (d: string): DateRange => ({ preset: "7d", start: new Date(`${d}T00:00:00Z`), end: new Date(`${d}T12:00:00Z`), interval: "hour", timeZone: "UTC" });

class Store implements StatsSource {
  reads = 0;
  #secret = 7;
  summary = vi.fn<StatsSource["summary"]>(async () => ({ visitors: ++this.reads, pageviews: 0 }));
  series = vi.fn<StatsSource["series"]>(async () => []);
  breakdown = vi.fn<StatsSource["breakdown"]>(async () => [{ key: "a", visitors: ++this.reads, pageviews: 0 }]);
  secret() {
    return this.#secret;
  }
}

describe("memoizeReads", () => {
  it("answers the same summary or breakdown once, and different ones apart", async () => {
    const store = new Store();
    const m = memoizeReads(store);
    const [a, b] = await Promise.all([m.summary("s", range("2026-12-01")), m.summary("s", range("2026-12-01"))]);
    expect(a).toBe(b);
    await m.summary("s", range("2026-12-02"));
    await m.summary("s", range("2026-12-01"), [{ dimension: "source", value: "x" }]);
    expect(store.summary).toHaveBeenCalledTimes(3);
    await m.breakdown("s", range("2026-12-01"), "source", 10);
    await m.breakdown("s", range("2026-12-01"), "source", 10);
    await m.breakdown("s", range("2026-12-01"), "source", 11);
    expect(store.breakdown).toHaveBeenCalledTimes(2);
  });

  it("asks again after a failed read", async () => {
    const store = new Store();
    store.summary.mockRejectedValueOnce(new Error("down"));
    const m = memoizeReads(store);
    await expect(m.summary("s", range("2026-12-01"))).rejects.toThrow("down");
    await expect(m.summary("s", range("2026-12-01"))).resolves.toMatchObject({ visitors: 1 });
  });

  it("passes every other method through to the store itself", async () => {
    const m = memoizeReads(new Store());
    expect(m.secret()).toBe(7);
    await m.series("s", range("2026-12-01"));
  });
});
