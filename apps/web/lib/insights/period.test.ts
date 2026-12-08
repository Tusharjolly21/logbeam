import { describe, expect, it } from "vitest";
import { comparedWith } from "./period";

const range = (start: string, end: string, timeZone = "UTC") => ({ preset: "custom" as const, start: new Date(start), end: new Date(end), interval: "day" as const, timeZone });

describe("comparedWith", () => {
  it("names days for longer periods, last day inclusive", () => {
    expect(comparedWith(range("2026-11-25T00:00:00Z", "2026-12-02T00:00:00Z"))).toBe("Compared with Nov 25 – Dec 1, 2026");
  });

  it("names times for a partial day, in the site's time zone", () => {
    expect(comparedWith(range("2026-12-07T00:00:00Z", "2026-12-07T14:20:00Z"))).toBe("Compared with Dec 7, 00:00 – 14:20");
    expect(comparedWith(range("2026-12-07T05:00:00Z", "2026-12-07T19:20:00Z", "America/New_York"))).toBe("Compared with Dec 7, 00:00 – 14:20");
  });

  it("names both days for a window across midnight", () => {
    expect(comparedWith(range("2026-12-06T23:50:00Z", "2026-12-07T00:20:00Z"))).toBe("Compared with Dec 6, 23:50 – Dec 7, 00:20");
  });
});
