import { parseExclusion, type Exclusion } from "@logbeam/sites";
import { describe, expect, it } from "vitest";
import { exclusionErrorSentence, ownVisits, ownVisitsRule } from "./exclusions-view";
import { ignoreLink } from "./ignore-link";

function errorFor(kind: string, value: string): string {
  const r = parseExclusion(kind, value);
  if (r.ok) throw new Error("expected an error");
  return exclusionErrorSentence(r.error);
}

describe("exclusionErrorSentence", () => {
  it("asks for a value when the field is empty", () => {
    expect(errorFor("ip", "  ")).toBe("Type a rule first.");
  });

  it("turns parser messages into sentences", () => {
    expect(errorFor("country", "India")).toBe("A two-letter country code, e.g. IN or US.");
    expect(errorFor("ip", "999.1.1.1")).toMatch(/^Not an IP address or CIDR range .*\.$/);
    expect(errorFor("path", "admin")).toMatch(/^A path starts with \//);
  });
});

describe("ownVisits", () => {
  // Tushar's three days on one home network (Dec 11 to 12), then today's address.
  const net = "2401:4900:8947:282a::/64";
  const old = ["2401:4900:8947:282a:f866:83e3:330b:3714", "2401:4900:8947:282a:69f5:25fe:6f0a:d906", "2401:4900:8947:282a:6014:25c9:7488:ada5"];
  const today = "2401:4900:8947:282a:1234:5678:9abc:def0";
  const ip = (value: string): Exclusion => ({ kind: "ip", value });

  it("yesterday's exact IPv6 rules don't cover today's address: nothing is left out, three are replaceable", () => {
    expect(ownVisits(old.map(ip), today)).toEqual({ ip: today, network: net, coverage: "none", replaces: 3 });
  });

  it("an exact IPv6 rule for today only lasts today", () => {
    expect(ownVisits(old.map(ip), old[2]!).coverage).toBe("today");
  });

  it("the /64 rule lasts, and so does any wider range", () => {
    expect(ownVisits([ip(net)], today).coverage).toBe("lasting");
    expect(ownVisits([ip("2401:4900::/32")], today).coverage).toBe("lasting");
    expect(ownVisits([ip("2401:4900:8947:282a:1234::/80")], today).coverage).toBe("today");
  });

  it("IPv4: the address itself lasts and there is no network", () => {
    expect(ownVisits([ip("203.0.113.7")], "203.0.113.7")).toEqual({ ip: "203.0.113.7", network: null, coverage: "lasting", replaces: 0 });
    expect(ownVisitsRule(ownVisits([], "203.0.113.7"))).toBe("203.0.113.7");
    expect(ownVisitsRule(ownVisits([], today))).toBe(net);
  });

  it("other kinds of rule never count as covering you", () => {
    expect(ownVisits([{ kind: "country", value: "IN" }], today).coverage).toBe("none");
  });
});

describe("ignoreLink", () => {
  it("points at the site with the tracker's flag", () => {
    expect(ignoreLink("nexus-ui.com")).toBe("https://nexus-ui.com/#logbeam=ignore");
    expect(ignoreLink("nexus-ui.com", "count")).toBe("https://nexus-ui.com/#logbeam=count");
  });
});
