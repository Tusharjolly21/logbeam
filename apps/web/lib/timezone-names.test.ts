import { describe, expect, it } from "vitest";
import { clockGap, modernZone, sameZone, zoneLongName, zoneOffsetLabel, zoneOffsetMinutes, zoneOptions, zonePlace, zoneSummary } from "./timezone-names";

const WINTER = new Date("2026-01-15T12:00:00Z");
const SUMMER = new Date("2026-07-15T12:00:00Z");

describe("zone names", () => {
  it("writes offsets the way people read them, following daylight saving", () => {
    expect(zoneOffsetLabel("Asia/Kolkata", WINTER)).toBe("UTC+5:30");
    expect(zoneOffsetLabel("America/Los_Angeles", WINTER)).toBe("UTC−8");
    expect(zoneOffsetLabel("America/Los_Angeles", SUMMER)).toBe("UTC−7");
    expect(zoneOffsetLabel("UTC", WINTER)).toBe("UTC");
    expect(zoneOffsetMinutes("Asia/Kolkata", WINTER)).toBe(330);
    expect(zoneOffsetMinutes("America/St_Johns", WINTER)).toBe(-210);
  });

  it("names a zone by its long name and place, and UTC as just UTC", () => {
    expect(zoneLongName("Asia/Kolkata", WINTER)).toBe("India Standard Time");
    expect(zoneSummary("Asia/Kolkata", WINTER)).toBe("India Standard Time (UTC+5:30)");
    expect(zoneSummary("UTC")).toBe("UTC");
    expect(zonePlace("America/Argentina/Buenos_Aires")).toBe("Buenos Aires");
    expect(zonePlace("UTC")).toBe("UTC");
  });

  it("treats aliases of one zone as the same zone", () => {
    expect(sameZone("Asia/Calcutta", "Asia/Kolkata")).toBe(true);
    expect(sameZone("Etc/UTC", "UTC")).toBe(true);
    expect(sameZone("UTC", "Asia/Kolkata")).toBe(false);
  });

  it("says how far the site's clock is from the viewer's", () => {
    expect(clockGap("UTC", "Asia/Kolkata", WINTER)).toBe("5 hours 30 minutes behind");
    expect(clockGap("Asia/Tokyo", "Asia/Kolkata", WINTER)).toBe("3 hours 30 minutes ahead of");
    expect(clockGap("Europe/London", "UTC", WINTER)).toBeNull();
    expect(clockGap("America/New_York", "America/Chicago", WINTER)).toBe("1 hour ahead of");
  });
});

describe("zoneOptions", () => {
  it("lists UTC first, then zones west to east, and adds the viewer's zone when the list misses it", () => {
    const options = zoneOptions(["Asia/Tokyo", "America/New_York", "UTC", "Europe/Berlin"], WINTER, ["Asia/Kathmandu"]);
    expect(options.map((o) => o.value)).toEqual(["UTC", "America/New_York", "Europe/Berlin", "Asia/Kathmandu", "Asia/Tokyo"]);
    expect(options[3]).toEqual({ value: "Asia/Kathmandu", label: "Kathmandu", hint: "Nepal Time · UTC+5:45" });
  });

  it("does not add the viewer's zone twice under another name", () => {
    expect(zoneOptions(["Asia/Kolkata"], WINTER, ["Asia/Calcutta"]).map((o) => o.value)).toEqual(["UTC", "Asia/Kolkata"]);
  });

  it("lists zones under their current names, as people search for them, even when the runtime uses old ones", () => {
    const options = zoneOptions(["Asia/Calcutta", "Europe/Kiev", "Asia/Saigon", "Etc/UTC"], WINTER);
    expect(options.map((o) => o.label)).toEqual(["UTC", "Kyiv", "Kolkata", "Ho Chi Minh"]);
    expect(modernZone("Asia/Calcutta")).toBe("Asia/Kolkata");
    expect(modernZone("Europe/Berlin")).toBe("Europe/Berlin");
  });
});
