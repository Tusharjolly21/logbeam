import { describe, expect, it } from "vitest";
import { resolveRange } from "./range";
import { rangeLabel } from "./range-label";

const now = new Date("2026-12-09T10:00:00Z");

describe("rangeLabel", () => {
  it("names a preset", () => {
    expect(rangeLabel(resolveRange({ range: "30d" }, now))).toBe("Last 30 days");
    expect(rangeLabel(resolveRange({}, now))).toBe("Last 7 days");
  });

  it("spells custom days out", () => {
    expect(rangeLabel(resolveRange({ range: "custom", from: "2026-12-01", to: "2026-12-05" }, now))).toBe("Dec 1 – Dec 5");
    expect(rangeLabel(resolveRange({ range: "custom", from: "2026-12-04", to: "2026-12-04" }, now))).toBe("Dec 4");
  });

  it("adds years only when the days span two", () => {
    expect(rangeLabel(resolveRange({ range: "custom", from: "2025-12-20", to: "2026-01-03" }, now))).toBe("Dec 20, 2025 – Jan 3, 2026");
  });
});
