import { describe, expect, it } from "vitest";
import { isReconnecting, isStale, newIds, nextPollDelay, POLL_MS, RECONNECTING_AFTER } from "./poll";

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

  it("only says reconnecting after more than one failed poll in a row", () => {
    expect(RECONNECTING_AFTER).toBe(2);
    expect(isReconnecting(0)).toBe(false);
    expect(isReconnecting(1)).toBe(false);
    expect(isReconnecting(2)).toBe(true);
  });

  it("treats a snapshot older than one poll as stale", () => {
    const now = Date.parse("2026-12-11T17:00:00.000Z");
    expect(isStale("2026-12-11T17:00:00.000Z", now)).toBe(false);
    expect(isStale("2026-12-11T16:59:56.000Z", now)).toBe(false);
    expect(isStale("2026-12-11T16:59:54.000Z", now)).toBe(true);
    expect(isStale("2026-12-11T16:50:00.000Z", now)).toBe(true);
    expect(isStale("not a time", now)).toBe(true);
  });

  it("finds rows that just arrived", () => {
    expect([...newIds([{ id: "a" }, { id: "b" }], [{ id: "c" }, { id: "a" }])]).toEqual(["c"]);
    expect(newIds([], []).size).toBe(0);
  });
});
