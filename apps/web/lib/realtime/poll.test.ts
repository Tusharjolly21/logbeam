import { describe, expect, it } from "vitest";
import { newIds, nextPollDelay, POLL_MS } from "./poll";

describe("polling", () => {
  it("backs off exponentially on failures, capped at a minute", () => {
    expect(nextPollDelay(0)).toBe(POLL_MS);
    expect(nextPollDelay(1)).toBe(10_000);
    expect(nextPollDelay(3)).toBe(40_000);
    expect(nextPollDelay(10)).toBe(60_000);
  });

  it("finds rows that just arrived", () => {
    expect([...newIds([{ id: "a" }, { id: "b" }], [{ id: "c" }, { id: "a" }])]).toEqual(["c"]);
    expect(newIds([], []).size).toBe(0);
  });
});
