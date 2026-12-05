import { describe, expect, it } from "vitest";
import { ALL_METRICS, metricSeries, type MetricDef } from "./metrics";

const metric = (key: string) => ALL_METRICS.find((m) => m.key === key) as MetricDef;
const series = [
  { t: "2026-12-01T00:00:00.000Z", visitors: 10, pageviews: 25 },
  { t: "2026-12-02T00:00:00.000Z", visitors: 0, pageviews: 0 },
  { t: "2026-12-03T00:00:00.000Z", visitors: 4, pageviews: 4 },
];

describe("all metrics", () => {
  it("reads each bucket", () => {
    expect(metricSeries(metric("visitors"), series)).toEqual([10, 0, 4]);
    expect(metricSeries(metric("pageviews"), series)).toEqual([25, 0, 4]);
  });

  it("does not divide by zero visitors", () => {
    expect(metricSeries(metric("viewsPerVisitor"), series)).toEqual([2.5, 0, 1]);
    expect(metric("viewsPerVisitor").of({ visitors: 0, pageviews: 0 })).toBe(0);
  });

  it("averages a period over all of it, not over its days", () => {
    // (25 + 4) / (10 + 4) = 2.07, not the mean of 2.5 and 1
    expect(metric("viewsPerVisitor").of({ visitors: 14, pageviews: 29 })).toBeCloseTo(2.07, 2);
  });

  it("formats whole and fractional values", () => {
    expect(metric("visitors").format(12345)).toBe("12,345");
    expect(metric("viewsPerVisitor").format(2)).toBe("2");
    expect(metric("viewsPerVisitor").format(2.0714)).toBe("2.07");
  });
});
