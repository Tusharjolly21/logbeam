import { describe, expect, it } from "vitest";
import { funnelLevel, reachedPerStep } from "./funnel";

describe("reachedPerStep", () => {
  it("turns deepest-level counts into visitors per step", () => {
    expect(reachedPerStep(3, [[1, 5], [2, 3], [3, 2]])).toEqual([10, 5, 2]);
    expect(reachedPerStep(3, [[3, 1]])).toEqual([1, 1, 1]);
    expect(reachedPerStep(2, [])).toEqual([0, 0]);
    expect(reachedPerStep(2, [[0, 9], [7, 9]])).toEqual([0, 0]); // out-of-range levels ignored
  });
});

describe("funnelLevel", () => {
  const is = (x: string) => (y: string) => y === x;
  const run = (timeline: string[], steps: string[], windowMs = 10) =>
    funnelLevel(timeline.map((v, t) => ({ v, t })), (e) => e.t, steps.map((s) => (e: { v: string }) => is(s)(e.v)), windowMs);

  it("follows the order of steps and allows other events in between", () => {
    expect(run(["a", "x", "b", "c"], ["a", "b", "c"])).toBe(3);
    expect(run(["b", "a", "c"], ["a", "b", "c"])).toBe(1);
    expect(run(["x"], ["a", "b"])).toBe(0);
  });

  it("restarts the chain on a later first step and respects the window", () => {
    // a at t=0, b at t=11 is outside the 10ms window; second a at t=2 makes b at t=11 within 9ms.
    expect(run(["a", "x", "a", "x", "x", "x", "x", "x", "x", "x", "x", "b"], ["a", "b"])).toBe(2);
    expect(run(["a", "x", "x", "x", "x", "x", "x", "x", "x", "x", "x", "b"], ["a", "b"])).toBe(1);
  });
});
