import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("./exclusions/actions", () => ({ addExclusion: vi.fn(), removeExclusion: vi.fn() }));
vi.mock("./alerts/actions", () => ({ addAlert: vi.fn(), removeAlert: vi.fn() }));
vi.mock("./privacy/actions", () => ({ deleteSubjectData: vi.fn() }));

const { ExclusionRules, listsAddress } = await import("./exclusions/exclusions-form");
const { AlertRows } = await import("./alerts/alerts-form");
const { PrivacyRequestForm, deletedSummary } = await import("./privacy/privacy-form");

const render = <P extends object>(c: (p: P) => React.ReactNode, p: P) => renderToStaticMarkup(createElement(c as never, p as never));

describe("Excluded traffic rows", () => {
  const ip = "203.0.113.7";

  it("no rules: says every visit counts, offers your own address and the add row", () => {
    const html = render(ExclusionRules, { siteId: "s1", rules: [], yourIp: ip, canEdit: true });
    expect(html).toContain("No rules yet");
    expect(html).toContain("Your own visits");
    expect(html).toContain(`You are on ${ip} right now`);
    expect(html).toContain(">Leave out<");
    expect(html).toContain("Add a rule");
  });

  it("your address already listed: a green Left out pill instead of the button", () => {
    const html = render(ExclusionRules, { siteId: "s1", rules: [{ id: "r1", kind: "ip", value: `${ip}/32` }], yourIp: ip, canEdit: true });
    expect(html).toContain('data-tone="good"');
    expect(html).not.toContain(">Leave out<");
    expect(html).toContain("your current address");
  });

  it("each rule is a row with its kind, a country by name, and a menu to remove it", () => {
    const html = render(ExclusionRules, {
      siteId: "s1",
      rules: [
        { id: "r1", kind: "path", value: "/admin/**" },
        { id: "r2", kind: "country", value: "IN" },
      ],
      yourIp: null,
      canEdit: true,
    });
    expect(html).toContain("/admin/**");
    expect(html).toContain("India");
    expect(html).toContain("Remove rule");
    expect(html).not.toContain("No rules yet");
  });

  it("viewers see the rules without any controls", () => {
    const html = render(ExclusionRules, { siteId: "s1", rules: [{ id: "r1", kind: "path", value: "/admin/**" }], yourIp: ip, canEdit: false });
    expect(html).toContain("/admin/**");
    expect(html).not.toContain("Remove rule");
    expect(html).not.toContain("Your own visits");
    expect(html).not.toContain("Add a rule");
  });

  it("listsAddress matches a bare address and its single-host ranges only", () => {
    expect(listsAddress([{ id: "a", kind: "ip", value: ip }], ip)).toBe(true);
    expect(listsAddress([{ id: "a", kind: "ip", value: `${ip}/32` }], ip)).toBe(true);
    expect(listsAddress([{ id: "a", kind: "ip", value: "203.0.113.0/24" }], ip)).toBe(false);
    expect(listsAddress([{ id: "a", kind: "hostname", value: ip }], ip)).toBe(false);
  });
});

describe("Traffic alert rows", () => {
  const alert = { id: "a1", kind: "spike" as const, channel: "email" as const, rule: "500 or more visitors in 30 minutes", destination: "Email to owners and admins", lastFiredAt: null };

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
