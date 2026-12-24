import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { OwnVisits } from "@/lib/exclusions-view";

vi.mock("./exclusions/actions", () => ({ addExclusion: vi.fn(), removeExclusion: vi.fn(), leaveOutOwn: vi.fn(), setAutoOwn: vi.fn() }));
vi.mock("./alerts/actions", () => ({ addAlert: vi.fn(), removeAlert: vi.fn() }));
vi.mock("./privacy/actions", () => ({ deleteSubjectData: vi.fn() }));

const { ExclusionRules, autoOwnHint, ownVisitsHint } = await import("./exclusions/exclusions-form");
const { AlertRows } = await import("./alerts/alerts-form");
const { PrivacyRequestForm, deletedSummary } = await import("./privacy/privacy-form");

const render = <P extends object>(c: (p: P) => React.ReactNode, p: P) => renderToStaticMarkup(createElement(c as never, p as never));

describe("Excluded traffic rows", () => {
  const ip = "203.0.113.7";
  const v4 = (coverage: OwnVisits["coverage"] = "none"): OwnVisits => ({ ip, network: null, coverage, replaces: 0 });
  const base = { siteId: "s1", domain: "example.com", canEdit: true, auto: false };

  it("no rules: says every visit counts, offers your own address, the device link and the add row", () => {
    const html = render(ExclusionRules, { ...base, rules: [], own: v4() });
    expect(html).toContain("No rules yet");
    expect(html).toContain("Your own visits");
    expect(html).toContain(`You are on ${ip} right now`);
    expect(html).toContain(">Leave out<");
    expect(html).toContain("Your phone and other browsers");
    expect(html).toContain("Get link");
    expect(html).toContain("Add a rule");
  });

  it("your address already left out: a green Left out pill instead of the button", () => {
    const html = render(ExclusionRules, { ...base, rules: [{ id: "r1", kind: "ip", value: ip, coversYou: true }], own: v4("lasting") });
    expect(html).toContain('data-tone="good"');
    expect(html).not.toContain(">Leave out<");
    expect(html).toContain("your current address");
  });

  it("a range that covers you says so on its row", () => {
    const html = render(ExclusionRules, { ...base, rules: [{ id: "r1", kind: "ip", value: "2001:db8::/64", coversYou: true }], own: null });
    expect(html).toContain("covers where you are now");
  });

  it("IPv6 left out only for today: offers the network instead", () => {
    const own: OwnVisits = { ip: "2001:db8::1", network: "2001:db8::/64", coverage: "today", replaces: 3 };
    const html = render(ExclusionRules, { ...base, rules: [{ id: "r1", kind: "ip", value: "2001:db8::1", coversYou: true }], own });
    expect(html).toContain(">Leave out network<");
    expect(html).not.toContain('data-tone="good"');
  });

  it("each rule is a row with its kind, a country by name, and a menu to remove it", () => {
    const html = render(ExclusionRules, {
      ...base,
      rules: [
        { id: "r1", kind: "path", value: "/admin/**" },
        { id: "r2", kind: "country", value: "IN" },
      ],
      own: null,
    });
    expect(html).toContain("/admin/**");
    expect(html).toContain("India");
    expect(html).toContain("Remove rule");
    expect(html).not.toContain("No rules yet");
  });

  it("viewers see the rules and the device link, without any controls", () => {
    const html = render(ExclusionRules, { ...base, rules: [{ id: "r1", kind: "path", value: "/admin/**" }], own: v4(), canEdit: false });
    expect(html).toContain("/admin/**");
    expect(html).not.toContain("Remove rule");
    expect(html).not.toContain("Your own visits");
    expect(html).not.toContain("Add a rule");
    expect(html).toContain("Your phone and other browsers");
    expect(html).not.toContain("Leave out your team automatically");
  });

  it("offers the automatic switch, off: explains why a rule added today can stop working", () => {
    const html = render(ExclusionRules, { ...base, rules: [], own: v4() });
    expect(html).toContain("Leave out your team automatically");
    expect(html).toContain('aria-checked="false"');
    expect(html).toContain(autoOwnHint(false));
  });

  it("automatic switch on: no daily button, and automatic rules say where they came from", () => {
    const html = render(ExclusionRules, {
      ...base,
      auto: true,
      rules: [{ id: "r1", kind: "ip", value: "2401:4900:1c38:1fc4::/64", coversYou: true, auto: true }],
      own: { ip: "2401:4900:1c38:1fc4::1", network: "2401:4900:1c38:1fc4::/64", coverage: "lasting", replaces: 0 },
    });
    expect(html).toContain('aria-checked="true"');
    expect(html).not.toContain("Your own visits");
    expect(html).toContain("automatic, from your team using LogBeam · covers where you are now");
  });
});

describe("ownVisitsHint", () => {
  const net = "2401:4900:8947:282a::/64";
  it("names the network for IPv6 and the address for IPv4", () => {
    expect(ownVisitsHint({ ip: "203.0.113.7", network: null, coverage: "lasting", replaces: 0 })).toBe("Left out: visits from 203.0.113.7, where you are now, are not counted.");
    expect(ownVisitsHint({ ip: "2401:4900:8947:282a::1", network: net, coverage: "lasting", replaces: 0 })).toContain(`your network ${net}`);
    expect(ownVisitsHint({ ip: "2401:4900:8947:282a::1", network: net, coverage: "none", replaces: 0 })).toBe(
      `You are on ${net} right now. Your devices pick a new address in it every day, so leave out the whole network.`,
    );
  });
  it("explains why today's address is not enough, and what the button tidies", () => {
    const hint = ownVisitsHint({ ip: "2401:4900:8947:282a::1", network: net, coverage: "today", replaces: 3 });
    expect(hint).toContain("Only today's address is left out");
    expect(hint).toContain("It replaces the 3 single addresses below.");
    expect(ownVisitsHint({ ip: "x", network: net, coverage: "today", replaces: 1 })).toContain("It replaces the single address below.");
  });
});

describe("Traffic alert rows", () => {
  const alert = { id: "a1", kind: "spike" as const, channel: "email" as const, rule: "500 or more visitors within an hour", destination: "Email to owners and admins", lastFiredAt: null };

  it("no alerts: an empty row and the add row", () => {
    const html = render(AlertRows, { siteId: "s1", alerts: [], urlChannels: true, canEdit: true });
    expect(html).toContain("No alerts yet");
    expect(html).toContain("Add an alert");
  });

  it("an alert: its kind, rule, destination, when it last went, and Remove in the menu", () => {
    const html = render(AlertRows, { siteId: "s1", alerts: [alert, { ...alert, id: "a2", kind: "drop" as const, lastFiredAt: "Dec 9, 3:00 PM" }], urlChannels: true, canEdit: true });
    expect(html).toContain("Traffic spike");
    expect(html).toContain(alert.rule);
    expect(html).toContain(alert.destination);
    expect(html).toContain("Not sent yet");
    expect(html).toContain("Last sent Dec 9, 3:00 PM");
    expect(html).toContain("Remove alert");
  });

  it("viewers get no menu and no add row", () => {
    const html = render(AlertRows, { siteId: "s1", alerts: [alert], urlChannels: true, canEdit: false });
    expect(html).not.toContain("Remove alert");
    expect(html).not.toContain("Add an alert");
  });
});

describe("Privacy request rows", () => {
  it("without an id, download and delete stay off", () => {
    const html = render(PrivacyRequestForm, { siteId: "s1", initialKind: "user", initialId: "" });
    expect(html).toContain("Find them by");
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>.*Download JSON/);
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Delete…/);
  });

  it("with an id, the download links to that person's export", () => {
    const html = render(PrivacyRequestForm, { siteId: "s1", initialKind: "visitor", initialId: "3f1c9b" });
    expect(html).toContain('href="/api/sites/s1/privacy/export?kind=visitor&amp;id=3f1c9b"');
    expect(html).toContain("Erase their data");
  });

  it("the deletion summary names only what matched", () => {
    expect(deletedSummary({ events: 8, links: 2, traits: 0 })).toBe("Removing 8 events and 2 device links. They leave every report within a few minutes.");
    expect(deletedSummary({ events: 0, links: 0, traits: 0 })).toBe("Nothing was stored for this id.");
  });
});
