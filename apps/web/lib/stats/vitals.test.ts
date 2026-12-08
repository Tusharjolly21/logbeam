import { describe, expect, it } from "vitest";
import { resolveRange } from "../range";
import { MemoryStats, type StoredEvent } from "./memory";
import { formatVital, p75, rate, score } from "./vitals";

describe("vitals helpers", () => {
  it("takes the 75th percentile as the nearest rank below", () => {
    expect(p75([])).toBeNull();
    expect(p75([5])).toBe(5);
    expect(p75([4, 1, 3, 2])).toBe(3); // index floor(0.75 * 3) = 2
    expect(p75([1, 2, 3, 4, 5])).toBe(4); // index 3
  });

  it("rates against Google's thresholds, good inclusive", () => {
    expect(rate("lcp", 2500)).toBe("good");
    expect(rate("lcp", 2501)).toBe("needs");
    expect(rate("lcp", 4000)).toBe("needs");
    expect(rate("lcp", 4001)).toBe("poor");
    expect(rate("cls", 0.1)).toBe("good");
    expect(rate("cls", 0.3)).toBe("poor");
    expect(score("inp", [100, 300, 600, 150])).toEqual({ samples: 4, p75: 300, good: 2, needs: 1, poor: 1 });
  });

  it("formats milliseconds and layout shift", () => {
    expect(formatVital("lcp", 180.4)).toBe("180 ms");
    expect(formatVital("lcp", 1912)).toBe("1.9 s");
    expect(formatVital("lcp", 12_400)).toBe("12 s");
    expect(formatVital("cls", 0.0512)).toBe("0.05");
    expect(formatVital("inp", null)).toBe("–");
  });
});

describe("MemoryStats vitals", () => {
  const now = new Date("2026-12-04T15:30:00Z");
  const range = resolveRange({ range: "7d" }, now);
  let n = 0;
  const v = (path: string, device: string, props: Record<string, number>, extra: Partial<StoredEvent> = {}): StoredEvent => ({
    event_id: `v${++n}`,
    site_id: "s1",
    ts: "2026-12-03T10:00:00Z",
    type: "vitals",
    name: "web_vitals",
    host: "example.com",
    path,
    referrer: "",
    utm: {},
    country: "US",
    device,
    browser: "Chrome",
    os: "",
    visitor_id: "a",
    props: JSON.stringify(props),
    ...extra,
  });
  const retried = v("/", "desktop", { lcp: 1200, cls: 0.01, ttfb: 100 });
  const stats = new MemoryStats([
    retried,
    { ...retried }, // the same event sent twice
    v("/", "mobile", { lcp: 3100, cls: 0.2, inp: 250, ttfb: 300 }),
    v("/blog", "mobile", { lcp: 4500, cls: 0.3, ttfb: 900 }, { ts: "2026-12-04T09:00:00Z" }),
    // Page views and other sites don't count.
    { ...v("/", "desktop", { lcp: 99_999 }), type: "pageview", name: "page_view" },
    v("/", "desktop", { lcp: 99_999 }, { site_id: "other" }),
  ]);

  it("scores each metric once per page load", async () => {
    const s = await stats.vitalsSummary("s1", range);
    expect(s.lcp).toEqual({ samples: 3, p75: 3100, good: 1, needs: 1, poor: 1 });
    expect(s.inp).toEqual({ samples: 1, p75: 250, good: 0, needs: 1, poor: 0 });
    expect(s.fcp).toEqual({ samples: 0, p75: null, good: 0, needs: 0, poor: 0 });
  });

  it("charts a metric's p75 per day, empty days null", async () => {
    const series = await stats.vitalsSeries("s1", range, "lcp", now);
    expect(series).toHaveLength(7);
    expect(series.find((p) => p.t.startsWith("2026-12-03"))).toEqual({ t: "2026-12-03T00:00:00.000Z", p75: 1200, samples: 2 });
    expect(series.find((p) => p.t.startsWith("2026-12-04"))).toMatchObject({ p75: 4500, samples: 1 });
    expect(series.filter((p) => p.p75 === null)).toHaveLength(5);
  });

  it("breaks a metric down by page and device", async () => {
    expect(await stats.vitalsBreakdown("s1", range, "page", "lcp", 10)).toEqual([
      { key: "/", samples: 2, p75: 1200, good: 1, needs: 1, poor: 0 },
      { key: "/blog", samples: 1, p75: 4500, good: 0, needs: 0, poor: 1 },
    ]);
    expect((await stats.vitalsBreakdown("s1", range, "device", "inp", 10)).map((r) => r.key)).toEqual(["mobile"]);
  });
});
