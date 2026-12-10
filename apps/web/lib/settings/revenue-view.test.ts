import { describe, expect, it } from "vitest";
import { connectedSummary, listWords, providerStatus, shortDate } from "./revenue-view";

describe("providerStatus", () => {
  it("is off without an endpoint, waiting without a secret, connected with one", () => {
    expect(providerStatus(null)).toBe("off");
    expect(providerStatus({ hasSecret: false })).toBe("waiting");
    expect(providerStatus({ hasSecret: true })).toBe("connected");
  });
});

describe("connectedSummary", () => {
  it("counts only connected providers out of all of them", () => {
    expect(connectedSummary(["connected", "waiting", "off"])).toBe("1 of 3 connected");
    expect(connectedSummary(["connected", "connected", "off"])).toBe("2 of 3 connected");
  });
  it("says none when nothing is connected yet, even while one waits for its secret", () => {
    expect(connectedSummary(["off", "waiting", "off"])).toBe("None connected yet");
  });
});

describe("listWords", () => {
  it("joins with commas and a final and", () => {
    expect(listWords([])).toBe("");
    expect(listWords(["a"])).toBe("a");
    expect(listWords(["a", "b"])).toBe("a and b");
    expect(listWords(["a", "b", "c"])).toBe("a, b and c");
  });
});

describe("shortDate", () => {
  const now = new Date("2026-12-10T06:00:00Z");
  it("shows month and day this year, in UTC", () => {
    expect(shortDate("2026-12-09T23:30:00Z", now)).toBe("Dec 9");
  });
  it("adds the year for other years", () => {
    expect(shortDate("2025-03-01T00:00:00Z", now)).toBe("Mar 1, 2025");
  });
});
