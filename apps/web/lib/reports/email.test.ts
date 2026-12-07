import { describe, expect, it } from "vitest";
import { MemoryStats } from "../stats/memory";
import { loadReportData, hasTraffic } from "./data";
import { periodLabel, reportEmail } from "./email";
import { lastFullPeriod } from "./period";
import { pageview } from "./test-fixtures";

const now = new Date("2026-12-07T09:00:00Z"); // Monday: last week is Nov 30 - Dec 6
const site = { id: "s1", name: "Acme", domain: "acme.com" };

// Last week: 3 visitors (a twice), /pricing top page, two from google. The week before: 2 visitors.
const stats = new MemoryStats([
  pageview("2026-12-01T10:00:00Z", "a", "/pricing", "www.google.com"),
  pageview("2026-12-01T10:05:00Z", "a", "/", "acme.com"),
  pageview("2026-12-02T10:00:00Z", "b", "/pricing", "www.google.com"),
  pageview("2026-12-03T10:00:00Z", "c", "/pricing", "news.ycombinator.com"),
  pageview("2026-11-24T10:00:00Z", "x", "/"),
  pageview("2026-11-25T10:00:00Z", "y", "/"),
  pageview("2026-12-07T08:00:00Z", "z", "/today"), // this week: not in the report
]);

describe("periodLabel", () => {
  it("names a week by its first and last day and a month by its name", () => {
    expect(periodLabel(lastFullPeriod("weekly", now))).toBe("Nov 30 – Dec 6, 2026");
    expect(periodLabel(lastFullPeriod("monthly", now))).toBe("November 2026");
  });
});

describe("report email", () => {
  it("reads the period's numbers, the period before and the top lists", async () => {
    const data = await loadReportData(stats, "s1", lastFullPeriod("weekly", now));
    expect(data.summary).toEqual({ pageviews: 4, visitors: 3 });
    expect(data.previous).toEqual({ pageviews: 2, visitors: 2 });
    expect(data.pages.map((r) => r.key)).toEqual(["/pricing", "/"]);
    expect(data.sources[0]).toMatchObject({ key: "www.google.com", visitors: 2 });
    expect(data.revenue).toBeNull();
    expect(hasTraffic(data)).toBe(true);
  });

  it("leads the subject with visitors and their change", async () => {
    const data = await loadReportData(stats, "s1", lastFullPeriod("weekly", now));
    const email = reportEmail({ site, period: lastFullPeriod("weekly", now), data, baseUrl: "https://logbeam.io", unsubscribeToken: "tok_abcdefghijklmnopqrstuv" });
    expect(email.subject).toBe("Acme: 3 visitors last week (up 50%)");
    expect(email.text).toContain("Weekly report · Nov 30 – Dec 6, 2026");
    expect(email.text).toContain("Unique visitors: 3 (up 50%)");
    expect(email.text).toContain("Pageviews: 4 (up 100%)");
    expect(email.text).toContain("/pricing  3");
  });

  it("links the dashboard to exactly the reported days", async () => {
    const period = lastFullPeriod("weekly", now);
    const email = reportEmail({ site, period, data: await loadReportData(stats, "s1", period), baseUrl: "https://logbeam.io", unsubscribeToken: null });
    expect(email.text).toContain("https://logbeam.io/dashboard/s1?from=2026-11-30&range=custom&to=2026-12-06");
  });

  it("shows the LogBeam mark, served by the app", async () => {
    const period = lastFullPeriod("weekly", now);
    const email = reportEmail({ site, period, data: await loadReportData(stats, "s1", period), baseUrl: "https://logbeam.io", unsubscribeToken: null });
    expect(email.html).toContain('src="https://logbeam.io/brand/email-mark.png"');
  });

  it("gives a page to unsubscribe in the body and a one-click POST link for the header", async () => {
    const period = lastFullPeriod("monthly", now);
    const email = reportEmail({ site, period, data: await loadReportData(stats, "s1", period), baseUrl: "https://logbeam.io", unsubscribeToken: "tok_abcdefghijklmnopqrstuv" });
    expect(email.text).toContain("Unsubscribe from this monthly report: https://logbeam.io/unsubscribe?token=tok_abcdefghijklmnopqrstuv");
    expect(email.unsubscribeUrl).toBe("https://logbeam.io/api/unsubscribe?token=tok_abcdefghijklmnopqrstuv");
  });

  it("leaves the one-click header out on a plain-http install, keeping the link in the body", async () => {
    const period = lastFullPeriod("weekly", now);
    const email = reportEmail({ site, period, data: await loadReportData(stats, "s1", period), baseUrl: "http://localhost:3000", unsubscribeToken: "tok_abcdefghijklmnopqrstuv" });
    expect(email.unsubscribeUrl).toBeNull();
    expect(email.text).toContain("http://localhost:3000/unsubscribe?token=tok_abcdefghijklmnopqrstuv");
  });

  it("has no unsubscribe link in a preview", async () => {
    const period = lastFullPeriod("weekly", now);
    const email = reportEmail({ site, period, data: await loadReportData(stats, "s1", period), baseUrl: "https://logbeam.io", unsubscribeToken: null });
    expect(email.unsubscribeUrl).toBeNull();
    expect(email.text).not.toContain("Unsubscribe");
    expect(email.text).toContain("Manage email reports: https://logbeam.io/settings/notifications");
  });

  it("says when a list is empty, and treats a quiet site as having nothing to report", async () => {
    const period = lastFullPeriod("weekly", now);
    const data = await loadReportData(new MemoryStats([]), "s1", period);
    expect(hasTraffic(data)).toBe(false);
    const email = reportEmail({ site, period, data, baseUrl: "https://logbeam.io", unsubscribeToken: null });
    expect(email.subject).toBe("Acme: 0 visitors last week");
    expect(email.text).toContain("No page views last week.");
  });

  it("marks a lower bounce rate as good news", async () => {
    const period = lastFullPeriod("weekly", now);
    const data = await loadReportData(stats, "s1", period);
    // Before: 2 one-page sessions (100% bounce). Now: a's session has 2 views, so 2 of 3 bounce (67%).
    const email = reportEmail({ site, period, data, baseUrl: "https://logbeam.io", unsubscribeToken: null });
    expect(email.text).toContain("Bounce rate: 67% (down 33%)");
    expect(email.html).toMatch(/color:#1f8a3b">&#9660; 33%/);
  });
});
