import { describe, expect, it } from "vitest";
import { indexAt, minutesAgo, positionOf, stepIndex } from "./scrub";

describe("indexAt", () => {
  it("maps x to the bar column under it", () => {
    expect(indexAt(0, 300, 30)).toBe(0);
    expect(indexAt(9.9, 300, 30)).toBe(0);
    expect(indexAt(10, 300, 30)).toBe(1);
    expect(indexAt(300, 300, 30)).toBe(29);
    expect(indexAt(-20, 300, 30)).toBe(0);
    expect(indexAt(999, 300, 30)).toBe(29);
  });
  it("snaps to the nearest point on a line", () => {
    expect(indexAt(0, 100, 5, "points")).toBe(0);
    expect(indexAt(12, 100, 5, "points")).toBe(0);
    expect(indexAt(13, 100, 5, "points")).toBe(1);
    expect(indexAt(100, 100, 5, "points")).toBe(4);
  });
  it("has no point on an empty chart", () => {
    expect(indexAt(5, 100, 0)).toBeNull();
    expect(indexAt(5, 0, 4)).toBeNull();
  });
});

describe("positionOf", () => {
  it("centres a bar in its column", () => {
    expect(positionOf(0, 4)).toBe(0.125);
    expect(positionOf(3, 4)).toBe(0.875);
  });
  it("puts line points on the edges", () => {
    expect(positionOf(0, 5, "points")).toBe(0);
    expect(positionOf(4, 5, "points")).toBe(1);
    expect(positionOf(0, 1, "points")).toBe(0.5);
  });
});

describe("stepIndex", () => {
  it("starts on the latest point, then steps and jumps", () => {
    expect(stepIndex(null, "ArrowLeft", 30)).toBe(29);
    expect(stepIndex(5, "ArrowLeft", 30)).toBe(4);
    expect(stepIndex(0, "ArrowLeft", 30)).toBe(0);
    expect(stepIndex(29, "ArrowRight", 30)).toBe(29);
    expect(stepIndex(5, "Home", 30)).toBe(0);
    expect(stepIndex(5, "End", 30)).toBe(29);
    expect(stepIndex(5, "Enter", 30)).toBeUndefined();
    expect(stepIndex(null, "ArrowRight", 0)).toBeUndefined();
  });
});

describe("minutesAgo", () => {
  const now = new Date("2026-12-09T09:30:20Z");
  it("reads like a person would say it", () => {
    expect(minutesAgo("2026-12-09T09:30:00Z", now)).toBe("now");
    expect(minutesAgo("2026-12-09T09:29:00Z", now)).toBe("1 min ago");
    expect(minutesAgo("2026-12-09T09:16:00Z", now)).toBe("14 min ago");
  });
});
