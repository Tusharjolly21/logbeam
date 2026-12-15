import { describe, expect, it } from "vitest";
import { OWN_NETWORK_EVERY_MS, ownNetworkDue } from "./own-network-ping";

describe("ownNetworkDue", () => {
  const now = Date.parse("2026-12-15T06:30:00Z");
  it("reports on first use, then once every 10 minutes", () => {
    expect(ownNetworkDue(null, now)).toBe(true);
    expect(ownNetworkDue(String(now - 60_000), now)).toBe(false);
    expect(ownNetworkDue(String(now - OWN_NETWORK_EVERY_MS), now)).toBe(true);
  });

  it("reports again when the stored time is garbage or in the future (a clock moved back)", () => {
    expect(ownNetworkDue("x", now)).toBe(true);
    expect(ownNetworkDue(String(now + 3600_000), now)).toBe(true);
  });
});
