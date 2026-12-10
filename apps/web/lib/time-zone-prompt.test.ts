import { describe, expect, it } from "vitest";
import { timeZonePrompt } from "./time-zone-prompt";

describe("timeZonePrompt", () => {
  it("explains a UTC site to a viewer in India in their own hours", () => {
    // 11:53 AM in India.
    const p = timeZonePrompt("UTC", "Asia/Kolkata", new Date("2026-12-10T06:23:00Z"))!;
    expect(p.title).toBe("Show this site in India Standard Time?");
    expect(p.body).toBe('Days here follow UTC, 5 hours 30 minutes behind your clock. So "Today" starts at 5:30 AM your time, and charts split the day at UTC midnight.');
    expect(p.switchLabel).toBe("Use India Standard Time");
    expect(p.keepLabel).toBe("Keep UTC");
    expect(p.viewerZone).toBe("Asia/Kolkata");
  });

  it("works the other way round, for a site ahead of the viewer", () => {
    const p = timeZonePrompt("Asia/Tokyo", "Europe/Berlin", new Date("2026-12-10T12:00:00Z"))!;
    expect(p.body).toContain("8 hours ahead of your clock");
    expect(p.body).toContain('"Today" starts at 4:00 PM your time');
    expect(p.body).toContain("charts split the day at Japan Standard Time midnight");
    expect(p.keepLabel).toBe("Keep Japan Standard Time");
  });

  it("stays quiet when the site already follows the viewer's zone, an alias of it, or the same clock", () => {
    const now = new Date("2026-12-10T06:23:00Z");
    expect(timeZonePrompt("Asia/Kolkata", "Asia/Kolkata", now)).toBeNull();
    expect(timeZonePrompt("Asia/Kolkata", "Asia/Calcutta", now)).toBeNull();
    expect(timeZonePrompt("UTC", "Europe/London", now)).toBeNull();
  });
});
