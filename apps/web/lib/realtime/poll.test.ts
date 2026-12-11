import { describe, expect, it } from "vitest";
import { isReconnecting, newIds, nextPollDelay, POLL_MS, RECONNECTING_AFTER } from "./poll";

describe("polling", () => {
  it("retries soon after one failure, then backs off, capped at 30 seconds", () => {
    expect(nextPollDelay(0)).toBe(POLL_MS);
    expect(nextPollDelay(1)).toBe(5_000);
    expect(nextPollDelay(2)).toBe(10_000);
    expect(nextPollDelay(3)).toBe(20_000);
    expect(nextPollDelay(4)).toBe(30_000);
    expect(nextPollDelay(50)).toBe(30_000);
    expect(nextPollDelay(-1)).toBe(POLL_MS);
  });

  it("only says reconnecting after more than one missed poll while data is on screen", () => {
    expect(RECONNECTING_AFTER).toBe(2);
    expect(isReconnecting(0, true)).toBe(false);
    expect(isReconnecting(1, true)).toBe(false);
    expect(isReconnecting(2, true)).toBe(true);
    expect(isReconnecting(0, false)).toBe(false);
    expect(isReconnecting(1, false)).toBe(true);
  });

  it("finds rows that just arrived", () => {
    expect([...newIds([{ id: "a" }, { id: "b" }], [{ id: "c" }, { id: "a" }])]).toEqual(["c"]);
    expect(newIds([], []).size).toBe(0);
  });
});
