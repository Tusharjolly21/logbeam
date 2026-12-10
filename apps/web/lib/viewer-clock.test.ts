import { describe, expect, it } from "vitest";
import {
  BROWSER_ZONE_COOKIE,
  CLOCK_COOKIE,
  clockCookie,
  clockLabel,
  clockOptions,
  clockTitle,
  needsRefresh,
  parseBrowserZone,
  parseClockChoice,
  resolveClock,
} from "./viewer-clock";

const WINTER = new Date("2026-01-15T12:00:00Z");
const SUMMER = new Date("2026-07-15T12:00:00Z");
const ZONES = ["UTC", "Asia/Kolkata", "America/New_York", "Europe/Berlin"];

describe("parseClockChoice", () => {
  it("reads the three kinds of choice", () => {
    expect(parseClockChoice("mine")).toBe("mine");
    expect(parseClockChoice("site")).toBe("site");
    expect(parseClockChoice("America/New_York")).toBe("America/New_York");
  });

  it("stores zones under their current names", () => {
    expect(parseClockChoice("Asia/Calcutta")).toBe("Asia/Kolkata");
  });

  it("falls back to the viewer's own time for nothing or nonsense", () => {
    expect(parseClockChoice(undefined)).toBe("mine");
    expect(parseClockChoice("")).toBe("mine");
    expect(parseClockChoice("Mars/Olympus")).toBe("mine");
  });
});

describe("parseBrowserZone", () => {
  it("keeps known zones and drops the rest", () => {
    expect(parseBrowserZone("Asia/Calcutta")).toBe("Asia/Kolkata");
    expect(parseBrowserZone("Nowhere/Land")).toBeNull();
    expect(parseBrowserZone(undefined)).toBeNull();
  });
});

describe("resolveClock", () => {
  it("shows the viewer's own zone by default", () => {
    expect(resolveClock("mine", "UTC", "Asia/Kolkata").zone).toBe("Asia/Kolkata");
  });

  it("uses the site's zone until the browser has said its own", () => {
    expect(resolveClock("mine", "UTC", null).zone).toBe("UTC");
  });

  it("follows the site's zone or a picked zone when asked", () => {
    expect(resolveClock("site", "Europe/Berlin", "Asia/Kolkata").zone).toBe("Europe/Berlin");
    expect(resolveClock("America/New_York", "UTC", "Asia/Kolkata").zone).toBe("America/New_York");
  });
});

describe("needsRefresh", () => {
  it("asks for a refresh when the page was drawn before the browser's zone was known", () => {
    expect(needsRefresh(resolveClock("mine", "UTC", null), "Asia/Kolkata")).toBe(true);
  });

  it("does not when the page already shows that zone, an alias of it, or another choice", () => {
    expect(needsRefresh(resolveClock("mine", "UTC", "Asia/Kolkata"), "Asia/Calcutta")).toBe(false);
    expect(needsRefresh(resolveClock("site", "UTC", null), "Asia/Kolkata")).toBe(false);
    expect(needsRefresh(resolveClock("mine", "UTC", null), null)).toBe(false);
  });
});

describe("labels", () => {
  it("writes the offset beside a time, following daylight saving", () => {
    expect(clockLabel({ zone: "Asia/Kolkata" }, WINTER)).toBe("UTC+5:30");
    expect(clockLabel({ zone: "Europe/Berlin" }, WINTER)).toBe("UTC+1");
    expect(clockLabel({ zone: "Europe/Berlin" }, SUMMER)).toBe("UTC+2");
    expect(clockLabel({ zone: "UTC" }, WINTER)).toBe("UTC");
  });

  it("says whose clock it is in the tooltip", () => {
    expect(clockTitle(resolveClock("mine", "UTC", "Asia/Kolkata"), WINTER)).toBe("Times in India Standard Time (UTC+5:30), your time. Click to change.");
    expect(clockTitle(resolveClock("site", "UTC", "Asia/Kolkata"), WINTER)).toBe("Times in UTC, the site's time. Click to change.");
    expect(clockTitle(resolveClock("America/New_York", "UTC", "Asia/Kolkata"), WINTER)).toBe("Times in Eastern Standard Time (UTC−5). Click to change.");
  });
});

describe("clockOptions", () => {
  it("puts your time and the site's time first, each naming its zone", () => {
    const [mine, site, ...rest] = clockOptions(resolveClock("mine", "UTC", "Asia/Kolkata"), ZONES, WINTER);
    expect(mine).toMatchObject({ value: "mine", label: "Your time", hint: "India Standard Time · UTC+5:30", pinned: true });
    expect(site).toMatchObject({ value: "site", label: "Site's time", hint: "UTC · set in site settings", pinned: true });
    expect(rest.map((o) => o.value)).toEqual(["UTC", "America/New_York", "Europe/Berlin", "Asia/Kolkata"]);
  });

  it("still offers your time before the browser has reported its zone", () => {
    expect(clockOptions(resolveClock("mine", "UTC", null), ZONES, WINTER)[0]!.hint).toBe("The time zone of this device");
  });

  it("keeps a hand-picked zone in the list even when the runtime does not list it", () => {
    const opts = clockOptions(resolveClock("Pacific/Chatham", "UTC", null), ZONES, WINTER);
    expect(opts.some((o) => o.value === "Pacific/Chatham")).toBe(true);
  });
});

describe("clockCookie", () => {
  it("keeps the choice for a year on every page", () => {
    expect(clockCookie(CLOCK_COOKIE, "America/New_York")).toBe("lb_clock=America%2FNew_York; Path=/; Max-Age=31536000; SameSite=Lax");
    expect(clockCookie(BROWSER_ZONE_COOKIE, "Asia/Kolkata", true)).toContain("; Secure");
  });
});
