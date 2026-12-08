import { describe, expect, it } from "vitest";
import { averageCompletion, funnelProgress, reachedPerStep } from "./funnel";

describe("reachedPerStep", () => {
  it("turns deepest-level counts into visitors per step", () => {
    expect(reachedPerStep(3, [[1, 5], [2, 3], [3, 2]])).toEqual([10, 5, 2]);
    expect(reachedPerStep(3, [[3, 1]])).toEqual([1, 1, 1]);
    expect(reachedPerStep(2, [])).toEqual([0, 0]);
    expect(reachedPerStep(2, [[0, 9], [7, 9]])).toEqual([0, 0]); // out-of-range levels ignored
  });
});

describe("funnelProgress", () => {
  const is = (x: string) => (y: string) => y === x;
  const run = (timeline: string[], steps: string[], windowMs = 10) =>
    funnelProgress(timeline.map((v, t) => ({ v, t })), (e) => e.t, steps.map((s) => (e: { v: string }) => is(s)(e.v)), windowMs);
  const level = (timeline: string[], steps: string[], windowMs = 10) => run(timeline, steps, windowMs).level;

  it("follows the order of steps and allows other events in between", () => {
    expect(level(["a", "x", "b", "c"], ["a", "b", "c"])).toBe(3);
    expect(level(["b", "a", "c"], ["a", "b", "c"])).toBe(1);
    expect(level(["x"], ["a", "b"])).toBe(0);
  });

  it("restarts the chain on a later first step and respects the window", () => {
    // a at t=0, b at t=11 is outside the 10ms window; second a at t=2 makes b at t=11 within 9ms.
    expect(level(["a", "x", "a", "x", "x", "x", "x", "x", "x", "x", "x", "b"], ["a", "b"])).toBe(2);
    expect(level(["a", "x", "x", "x", "x", "x", "x", "x", "x", "x", "x", "b"], ["a", "b"])).toBe(1);
  });

  it("times the first full completion from its chain's start", () => {
    expect(run(["a", "x", "b", "x", "c"], ["a", "b", "c"])).toEqual({ level: 3, completionMs: 4 });
    // The second a restarts the chain, so the time counts from t=2.
    expect(run(["a", "x", "a", "b"], ["a", "b"])).toEqual({ level: 2, completionMs: 1 });
    // A later, faster completion does not replace the first one.
    expect(run(["a", "x", "x", "b", "a", "b"], ["a", "b"])).toEqual({ level: 2, completionMs: 3 });
    expect(run(["a", "b"], ["a", "b", "c"])).toEqual({ level: 2, completionMs: null });
    expect(run(["x"], ["a", "b"])).toEqual({ level: 0, completionMs: null });
  });

  it("lets a wider window join steps further apart", () => {
    const far = ["a", ...new Array(20).fill("x"), "b"];
    expect(level(far, ["a", "b"], 10)).toBe(1);
    expect(run(far, ["a", "b"], 30)).toEqual({ level: 2, completionMs: 21 });
  });
});

describe("averageCompletion", () => {
  it("is the rounded mean, or null for nobody", () => {
    expect(averageCompletion([1000, 2000, 4000])).toBe(2333);
    expect(averageCompletion([])).toBeNull();
  });
});
