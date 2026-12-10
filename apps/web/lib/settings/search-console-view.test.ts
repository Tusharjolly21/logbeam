import { describe, expect, it } from "vitest";
import type { SearchConsoleConnection } from "../search-console/types";
import { CONNECT_NOTES, connectNote, searchConsoleStatus, searchConsoleView } from "./search-console-view";

const T0 = new Date("2026-12-10T12:00:00Z");
const conn = (over: Partial<SearchConsoleConnection> = {}): SearchConsoleConnection => ({
  siteId: "s1",
  googleEmail: "me@x.com",
  refreshSealed: "v1.a.b",
  property: "sc-domain:x.com",
  connectedBy: "u1",
  connectedAt: T0,
  brokenAt: null,
  brokenReason: null,
  ...over,
});
const list = { ok: true as const, value: [{ url: "sc-domain:x.com", permission: "siteOwner" }, { url: "https://other.com/", permission: "siteFullUser" }] };

describe("Search Console settings view", () => {
  it("says when the server cannot connect Google, before anything else", () => {
    const v = searchConsoleView({ availability: "no_google_app", connection: conn(), domain: "x.com", properties: null });
    expect(v).toEqual({ kind: "unavailable", reason: "no_google_app" });
    expect(searchConsoleStatus(v)).toEqual({ label: "Not available yet", tone: "off" });
  });

  it("walks disconnected, pick, connected and broken", () => {
    expect(searchConsoleView({ availability: "ready", connection: null, domain: "x.com", properties: null }).kind).toBe("disconnected");
    const pick = searchConsoleView({ availability: "ready", connection: conn({ property: null }), domain: "x.com", properties: list });
    expect(pick).toMatchObject({ kind: "pick", choices: [{ url: "sc-domain:x.com", name: "x.com", kind: "Domain", matches: true }, { url: "https://other.com/", name: "other.com", kind: "URL prefix", matches: false }] });
    expect(searchConsoleStatus(pick).tone).toBe("waiting");
    const ok = searchConsoleView({ availability: "ready", connection: conn(), domain: "x.com", properties: list });
    expect(ok).toMatchObject({ kind: "connected", property: { url: "sc-domain:x.com", name: "x.com", kind: "Domain", matches: true } });
    expect(searchConsoleStatus(ok)).toEqual({ label: "Connected", tone: "good" });
    const broken = searchConsoleView({ availability: "ready", connection: conn({ brokenAt: T0, brokenReason: "Removed" }), domain: "x.com", properties: null });
    expect(broken).toEqual({ kind: "broken", email: "me@x.com", reason: "Removed", since: T0 });
    expect(searchConsoleStatus(broken).tone).toBe("bad");
  });

  it("flags a property for another site, and keeps the error when Google cannot list", () => {
    const other = searchConsoleView({ availability: "ready", connection: conn({ property: "https://other.com/" }), domain: "x.com", properties: list });
    expect(other).toMatchObject({ kind: "connected", property: { matches: false } });
    const failed = searchConsoleView({ availability: "ready", connection: conn({ property: null }), domain: "x.com", properties: { ok: false, error: "Google is down" } });
    expect(failed).toMatchObject({ kind: "pick", choices: null, listError: "Google is down" });
  });

  it("only shows known notes", () => {
    expect(connectNote("connected")).toBe("connected");
    expect(connectNote("<script>")).toBeNull();
    expect(connectNote(undefined)).toBeNull();
    expect(Object.keys(CONNECT_NOTES)).toHaveLength(6);
  });
});
