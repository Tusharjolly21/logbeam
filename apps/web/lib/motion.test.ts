import { describe, expect, it } from "vitest";
import { countAt, easeOutCubic } from "./motion";

describe("easeOutCubic", () => {
  it("runs from 0 to 1 and clamps outside", () => {
    expect(easeOutCubic(0)).toBe(0);
    expect(easeOutCubic(1)).toBe(1);
    expect(easeOutCubic(-3)).toBe(0);
    expect(easeOutCubic(9)).toBe(1);
  });
  it("is ahead of linear in the middle", () => {
    expect(easeOutCubic(0.5)).toBeGreaterThan(0.5);
  });
});

describe("countAt", () => {
  it("starts at from and ends exactly on to", () => {
    expect(countAt(0, 1308, 0, 800)).toBe(0);
    expect(countAt(0, 1308, 800, 800)).toBe(1308);
    expect(countAt(0, 1308, 5000, 800)).toBe(1308);
  });
  it("counts down as well as up, in whole numbers", () => {
    const mid = countAt(100, 0, 400, 800);
    expect(Number.isInteger(mid)).toBe(true);
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(100);
  });
  it("jumps straight to the end for a zero duration", () => {
    expect(countAt(0, 50, 0, 0)).toBe(50);
  });
});
