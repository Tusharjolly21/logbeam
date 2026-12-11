import { describe, expect, it } from "vitest";
import { purchasingJourneys } from "./journeys";
import type { PurchaseRow, VisitorEvent } from "./types";

const view = (id: string, visitorId: string, ts: string, path: string, referrer = ""): VisitorEvent => ({
  id, visitorId, ts, type: "pageview", name: "page_view", host: "example.com", path, referrer, country: "DE", device: "", browser: "", os: "", props: {},
});
const buy = (visitorId: string, ts: string): PurchaseRow => ({ eventId: `p-${visitorId}`, visitorId, customer: visitorId, ts, amountCents: 1900, currency: "USD", orderId: "o1", payer: null, charged: null });

describe("purchasingJourneys", () => {
  const events = [
    view("1", "a", "2026-12-01T10:00:00Z", "/blog", "news.ycombinator.com"),
    view("2", "a", "2026-12-01T10:02:00Z", "/pricing", "example.com"),
    view("3", "a", "2026-12-03T09:00:00Z", "/signup"),
    view("4", "a", "2026-12-04T09:00:00Z", "/after"), // after the payment
    view("5", "b", "2026-12-03T08:00:00Z", "/"),
  ];

  it("reads only the buyer's own events up to the payment", () => {
    const [row] = purchasingJourneys([buy("a", "2026-12-03T09:10:00Z")], events);
    expect(row).toMatchObject({ known: true, cameFrom: "news.ycombinator.com", landedOn: "/blog", pagesBefore: 3, visitCount: 2, country: "DE" });
    expect(row!.timeToPaySeconds).toBe(169_800); // 1d 23h 10m
  });

  it("marks buyers never seen before paying", () => {
    const [row] = purchasingJourneys([buy("zz", "2026-12-03T09:10:00Z")], events);
    expect(row).toMatchObject({ known: false, cameFrom: "", landedOn: "", pagesBefore: 0, timeToPaySeconds: null });
  });
});
