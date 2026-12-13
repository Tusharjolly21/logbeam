import { describe, expect, it } from "vitest";
import { demoWaitlist } from "./demo-reader";
import {
  filterWaitlist,
  parseWaitlistFilter,
  toWaitlistView,
  waitlistCsvRows,
  waitlistTotals,
} from "./waitlist";

const NOW = new Date("2026-12-13T09:00:00Z");
const rows = demoWaitlist(NOW).map(toWaitlistView);

describe("admin waitlist", () => {
  it("splits people who made an account from those who did not", () => {
    expect(filterWaitlist(rows, "", "joined").map((r) => r.email)).toEqual([
      "maya@northwind.example",
    ]);
    expect(filterWaitlist(rows, "", "waiting")).toHaveLength(rows.length - 1);
    expect(parseWaitlistFilter("x")).toBe("all");
  });

  it("searches email and page", () => {
    expect(filterWaitlist(rows, "PRICING", "all").map((r) => r.email)).toEqual([
      "raj@copper.example",
    ]);
    expect(filterWaitlist(rows, "kai@", "all")).toHaveLength(1);
  });

  it("adds up the list and finds the page most people joined from", () => {
    expect(waitlistTotals(rows, NOW)).toEqual({
      entries: 6,
      thisWeek: 0,
      converted: 1,
      topSource: { source: "/", count: 3 },
    });
    expect(waitlistTotals([], NOW).topSource).toBeNull();
  });

  it("shows an empty source as the home page", () => {
    expect(
      toWaitlistView({
        email: "a@x.com",
        source: "",
        createdAt: NOW,
        signedUpAt: null,
      }).source,
    ).toBe("/");
  });

  it("writes CSV rows", () => {
    expect(waitlistCsvRows([rows[0]!])).toEqual([
      ["ida@meadow.example", "/", "2026-11-23 09:00", null],
    ]);
  });
});
