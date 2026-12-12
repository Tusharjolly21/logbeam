import { describe, expect, it } from "vitest";
import { viewerIsExcluded } from "./own-visits";

describe("viewerIsExcluded", () => {
  const ipv6 = "2401:4900:8947:282a:f866:83e3:330b:3714";

  it("is false without rules", () => {
    expect(viewerIsExcluded([], { ip: ipv6, country: "IN" })).toBe(false);
  });

  it("matches the viewer's exact address, as saved by 'Your own visits'", () => {
    expect(viewerIsExcluded([{ kind: "ip", value: `${ipv6}/128` }], { ip: ipv6, country: "IN" })).toBe(true);
  });

  it("matches an address inside a saved range", () => {
    expect(viewerIsExcluded([{ kind: "ip", value: "2401:4900:8947::/48" }], { ip: ipv6, country: "" })).toBe(true);
    expect(viewerIsExcluded([{ kind: "ip", value: "203.0.113.0/24" }], { ip: "203.0.113.9", country: "" })).toBe(true);
  });

  it("does not match another address", () => {
    expect(viewerIsExcluded([{ kind: "ip", value: "203.0.113.7/32" }], { ip: "198.51.100.1", country: "IN" })).toBe(false);
  });

  it("matches a country rule for the viewer's country", () => {
    expect(viewerIsExcluded([{ kind: "country", value: "IN" }], { ip: "198.51.100.1", country: "IN" })).toBe(true);
    expect(viewerIsExcluded([{ kind: "country", value: "IN" }], { ip: "198.51.100.1", country: "" })).toBe(false);
  });

  it("ignores page and hostname rules, which are about pages, not the viewer", () => {
    expect(viewerIsExcluded([{ kind: "path", value: "/**" }, { kind: "hostname", value: "example.com" }], { ip: ipv6, country: "IN" })).toBe(false);
  });

  it("never matches an unknown address", () => {
    expect(viewerIsExcluded([{ kind: "ip", value: "0.0.0.0/0" }], { ip: "unknown", country: "" })).toBe(false);
    expect(viewerIsExcluded([{ kind: "ip", value: "0.0.0.0/0" }], { ip: "", country: "" })).toBe(false);
  });
});
