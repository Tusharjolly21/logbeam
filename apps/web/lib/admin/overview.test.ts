import { DEFAULT_CATALOG } from "@logbeam/billing";
import { describe, expect, it } from "vitest";
import { toAccountView } from "./accounts";
import { demoAccounts, demoSubscriptions } from "./demo-reader";
import { attention, signupFunnel } from "./overview";
import { toRevenueRow } from "./revenue";

const NOW = new Date("2026-12-13T09:00:00Z");
const accounts = demoAccounts(NOW).map((r) => toAccountView(r, DEFAULT_CATALOG, NOW));
const revenue = demoSubscriptions(NOW).map((s) => toRevenueRow(s, DEFAULT_CATALOG, NOW));

describe("admin overview", () => {
  it("counts how far sign-ups get, each step as a share of everyone", () => {
    const steps = signupFunnel(accounts);
    expect(steps.map((s) => s.key)).toEqual(["signed_up", "confirmed", "site", "counting", "plan", "paying"]);
    expect(steps[0]).toEqual({ key: "signed_up", label: "Signed up", count: 10, share: 1 });
    expect(steps.find((s) => s.key === "site")!.count).toBe(accounts.filter((a) => a.siteCount > 0).length);
    expect(steps.at(-1)!.count).toBe(4);
    expect(signupFunnel([]).every((s) => s.share === 0)).toBe(true);
  });

  it("lists what needs a look, most urgent first", () => {
    const items = attention(accounts, revenue, NOW);
    expect(items[0]).toMatchObject({ key: "failing", tone: "bad", title: "1 payment failing", detail: "jonas@kiln.example", href: "/admin/revenue" });
    expect(items.map((i) => i.key)).toEqual(expect.arrayContaining(["cancelling", "no_site", "unconfirmed"]));
  });

  it("is calm when nothing needs a look", () => {
    expect(attention([], [], NOW)).toEqual([]);
  });
});
