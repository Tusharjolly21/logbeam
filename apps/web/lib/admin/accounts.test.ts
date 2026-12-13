import { DEFAULT_CATALOG } from "@logbeam/billing";
import { describe, expect, it } from "vitest";
import {
  accountCsvRows,
  accountTotals,
  changePercent,
  filterAccounts,
  parseAccountFilter,
  planState,
  signupsPerDay,
  toAccountView,
} from "./accounts";
import { demoAccounts } from "./demo-reader";
import type { AccountRecord, PlanRecord } from "./types";

const NOW = new Date("2026-12-13T09:00:00Z");
const DAY = 86_400_000;
const at = (days: number) => new Date(NOW.getTime() + days * DAY);
const plan = (p: Partial<PlanRecord>): PlanRecord => ({
  planId: "1m",
  interval: "month",
  status: "active",
  provider: "polar",
  trialEndsAt: null,
  currentPeriodEnd: null,
  cancelAtPeriodEnd: false,
  ...p,
});
const state = (p: PlanRecord | null) => planState(p, DEFAULT_CATALOG, NOW);

describe("planState", () => {
  it("says No plan when the workspace never picked one", () => {
    expect(state(null)).toEqual({ kind: "none", label: "No plan", detail: "" });
  });

  it("tells a card trial from a paid plan by the trial end", () => {
    expect(state(plan({ trialEndsAt: at(5) }))).toEqual({
      kind: "trial",
      label: "Trial · 1M",
      detail: "First charge Dec 18",
    });
    expect(
      state(plan({ trialEndsAt: at(-5), currentPeriodEnd: at(25) })),
    ).toEqual({ kind: "paying", label: "1M monthly", detail: "Renews Jan 7" });
  });

  it("marks a trial cancelled before its first charge", () => {
    expect(
      state(plan({ trialEndsAt: at(2), cancelAtPeriodEnd: true })).detail,
    ).toBe("Cancelled, ends Dec 15");
  });

  it("shows plans that will not renew, failing payments and ended plans", () => {
    expect(
      state(plan({ cancelAtPeriodEnd: true, currentPeriodEnd: at(3) })),
    ).toMatchObject({ kind: "cancelling", detail: "Cancels Dec 16" });
    expect(
      state(plan({ status: "cancelled", currentPeriodEnd: at(3) })),
    ).toMatchObject({ kind: "cancelling" });
    expect(
      state(plan({ status: "cancelled", currentPeriodEnd: at(-3) })),
    ).toMatchObject({ kind: "ended", label: "Plan ended" });
    expect(state(plan({ status: "past_due" }))).toMatchObject({
      kind: "failing",
      detail: "Payment failing, retrying",
    });
    expect(state(plan({ status: "on_hold" }))).toMatchObject({
      kind: "failing",
    });
    expect(state(plan({ status: "expired" }))).toMatchObject({ kind: "ended" });
  });

  it("names a plan LogBeam gives for free", () => {
    expect(
      state(plan({ provider: "logbeam", planId: "20m", interval: "year" })),
    ).toEqual({
      kind: "free",
      label: "Free · 20M",
      detail: "Given by LogBeam",
    });
  });

  it("handles the old no-card trial", () => {
    expect(
      state(plan({ status: "trialing", provider: null, trialEndsAt: at(1) })),
    ).toMatchObject({ kind: "trial" });
    expect(
      state(plan({ status: "trialing", provider: null, trialEndsAt: at(-1) })),
    ).toMatchObject({ kind: "ended", label: "Trial ended" });
  });

  it("shows a yearly plan and an unknown plan id as they are", () => {
    expect(state(plan({ interval: "year", planId: "5m" })).label).toBe(
      "5M yearly",
    );
    expect(state(plan({ planId: "legacy" })).label).toBe("legacy monthly");
  });
});

const views = demoAccounts(NOW).map((r) =>
  toAccountView(r, DEFAULT_CATALOG, NOW),
);

describe("account list", () => {
  it("keeps the plan's monthly events next to the usage, but not for an ended plan", () => {
    const record: AccountRecord = demoAccounts(NOW)[0]!;
    expect(toAccountView(record, DEFAULT_CATALOG, NOW).eventsLimit).toBe(
      1_000_000,
    );
    expect(
      toAccountView(
        { ...record, plan: plan({ status: "expired" }) },
        DEFAULT_CATALOG,
        NOW,
      ).eventsLimit,
    ).toBeNull();
    expect(
      toAccountView({ ...record, plan: null }, DEFAULT_CATALOG, NOW)
        .eventsLimit,
    ).toBeNull();
  });

  it("searches email, name, workspace and site domains, ignoring case", () => {
    expect(filterAccounts(views, "MAYA", "all").map((r) => r.email)).toEqual([
      "maya@northwind.example",
    ]);
    expect(
      filterAccounts(views, "shop.lumen", "all").map((r) => r.email),
    ).toEqual(["ana@lumen.example"]);
    expect(filterAccounts(views, "nobody-here", "all")).toEqual([]);
    expect(filterAccounts(views, "  ", "all")).toHaveLength(views.length);
  });

  it("filters by plan and by confirmed email", () => {
    const kinds = (f: Parameters<typeof filterAccounts>[2]) =>
      new Set(filterAccounts(views, "", f).map((r) => r.plan.kind));
    expect(kinds("paying")).toEqual(
      new Set(["paying", "failing", "cancelling"]),
    );
    expect(kinds("trial")).toEqual(new Set(["trial"]));
    expect(kinds("none")).toEqual(new Set(["none"]));
    expect(
      filterAccounts(views, "", "unconfirmed").every((r) => !r.confirmed),
    ).toBe(true);
    expect(parseAccountFilter("bogus")).toBe("all");
    expect(parseAccountFilter("trial")).toBe("trial");
  });

  it("adds up the headline figures", () => {
    const t = accountTotals(views, NOW);
    expect(t.accounts).toBe(10);
    expect(t.paying).toBe(filterAccounts(views, "", "paying").length);
    expect(t.trial).toBe(2);
    expect(t.confirmed).toBe(views.filter((r) => r.confirmed).length);
    expect(t.newThisWeek + t.newLastWeek).toBeLessThanOrEqual(t.accounts);
    expect(t.newThisWeek).toBe(
      views.filter((r) => Date.parse(r.joinedAt) > NOW.getTime() - 7 * DAY)
        .length,
    );
  });

  it("counts sign-ups per UTC day, oldest first, today last", () => {
    const rows = [
      { joinedAt: "2026-12-13T00:30:00Z" },
      { joinedAt: "2026-12-13T08:00:00Z" },
      { joinedAt: "2026-12-12T23:59:00Z" },
      { joinedAt: "2026-11-01T00:00:00Z" },
    ];
    const s = signupsPerDay(rows, 7, NOW);
    expect(s).toHaveLength(7);
    expect(s[0]!.t).toBe("2026-12-07T00:00:00.000Z");
    expect(s.at(-1)).toEqual({ t: "2026-12-13T00:00:00.000Z", count: 2 });
    expect(s.at(-2)!.count).toBe(1);
    expect(s.reduce((n, p) => n + p.count, 0)).toBe(3);
  });

  it("gives no change without a week to compare with", () => {
    expect(changePercent(4, 0)).toBeNull();
    expect(changePercent(6, 4)).toBe(50);
  });

  it("writes one CSV row per account with plain values", () => {
    const [row] = accountCsvRows([views[0]!]);
    expect(row).toEqual([
      "maya@northwind.example",
      "Maya Chen",
      expect.stringMatching(/^2026-12-12 \d\d:\d\d$/),
      "yes",
      expect.any(String),
      "Maya's workspace",
      "owner",
      1,
      2,
      "northwind.example blog.northwind.example",
      "1M monthly",
      "paying",
      "Renews Dec 31",
      80000,
      1_000_000,
    ]);
  });
});
