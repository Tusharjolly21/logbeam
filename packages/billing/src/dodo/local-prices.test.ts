import { describe, expect, it } from "vitest";
import { DEFAULT_CATALOG } from "../plans";
import { DODO_CURRENCIES, localPrice } from "../regional-prices";
import { DodoLocalPricesError, localPriceSpecs, syncDodoLocalPrices } from "./local-prices";
import type { DodoProduct } from "./provider";

type Call = { url: string; method: string; body: Record<string, unknown> | undefined };

/** A fake Dodo holding localized prices per product. Records every call. */
function fakeDodo(opts: { existing?: Record<string, { currency: string; amount: number }[]>; status?: (c: Call) => number | null } = {}) {
  const calls: Call[] = [];
  const fake = (async (url: string, init: RequestInit) => {
    const call: Call = { url, method: init.method ?? "GET", body: init.body ? JSON.parse(init.body as string) : undefined };
    calls.push(call);
    const forced = opts.status?.(call);
    if (forced) return new Response(JSON.stringify({ code: "TEST", message: "forced" }), { status: forced });
    if (call.method === "GET") {
      const id = decodeURIComponent(url.split("/products/")[1]!.split("/")[0]!);
      return new Response(JSON.stringify({ items: opts.existing?.[id] ?? [] }));
    }
    return new Response(JSON.stringify({ id: "lcp_1" }));
  }) as unknown as typeof fetch;
  return { calls, fake };
}

const PRODUCTS: DodoProduct[] = [
  { productId: "pdt_300k_month", planId: "300k", interval: "month" },
  { productId: "pdt_300k_year", planId: "300k", interval: "year" },
];
const noSleep = async () => {};
const others = [...DODO_CURRENCIES].filter((c) => c !== "usd");

describe("Dodo local prices", () => {
  it("prices every Dodo currency but dollars, exactly as the pricing page shows them", () => {
    const specs = localPriceSpecs({ month: 900, year: 9000 }, "month");
    expect(specs).toHaveLength(80);
    expect(specs.map((s) => s.currency)).not.toContain("usd");
    expect(specs.find((s) => s.currency === "inr")).toEqual({ currency: "inr", amount: 36_900 });
    expect(specs.find((s) => s.currency === "jpy")).toEqual({ currency: "jpy", amount: localPrice({ month: 900, year: 9000 }, "month", "jpy") });
  });

  it("keeps every amount Dodo can take: a whole number above Dodo's subscription minimum and within int32", () => {
    for (const plan of DEFAULT_CATALOG.plans) {
      for (const interval of ["month", "year"] as const) {
        for (const { currency, amount } of localPriceSpecs(plan.priceCents, interval)) {
          expect(Number.isInteger(amount), `${plan.id} ${interval} ${currency}`).toBe(true);
          expect(amount).toBeGreaterThan(0);
          expect(amount).toBeLessThan(2 ** 31);
        }
      }
    }
  });

  it("turns on by-currency mode and adds every price to a product that has none", async () => {
    const { calls, fake } = fakeDodo();
    const r = await syncDodoLocalPrices({ apiKey: "k", mode: "live", catalog: DEFAULT_CATALOG, products: PRODUCTS, fetch: fake, sleep: noSleep });
    expect(calls[0]).toMatchObject({ method: "GET", url: "https://live.dodopayments.com/products/pdt_300k_month/localized-prices" });
    expect(calls[1]).toEqual({ method: "PATCH", url: "https://live.dodopayments.com/products/pdt_300k_month", body: { pricing_mode: "by_currency" } });
    expect(calls[2]).toMatchObject({ method: "POST", url: "https://live.dodopayments.com/products/pdt_300k_month/localized-prices" });
    expect(calls.filter((c) => c.method === "POST")).toHaveLength(160);
    expect(calls.find((c) => c.method === "POST" && c.body?.currency === "INR" && c.url.includes("year"))!.body).toEqual({ currency: "INR", amount: 369_000 });
    expect(r).toMatchObject({ kept: 0, warnings: [] });
    expect(r.added).toHaveLength(160);
    expect(r.added).toContain("300k:year INR");
  });

  it("adds only what is missing, never changes a price already set, and warns when one differs", async () => {
    const all = localPriceSpecs({ month: 900, year: 9000 }, "month").map((s) => ({ currency: s.currency.toUpperCase(), amount: s.amount }));
    const existing = {
      pdt_300k_month: all.map((p) => (p.currency === "EUR" ? { ...p, amount: 999 } : p)),
      pdt_300k_year: [{ currency: "INR", amount: 369_000 }],
    };
    const { calls, fake } = fakeDodo({ existing });
    const r = await syncDodoLocalPrices({ apiKey: "k", mode: "test", catalog: DEFAULT_CATALOG, products: PRODUCTS, fetch: fake, sleep: noSleep });
    expect(r.warnings).toEqual([expect.stringMatching(/^300k:month \(pdt_300k_month\) costs 999 EUR in Dodo, regional-prices\.ts says \d+$/)]);
    expect(calls.filter((c) => c.method === "PATCH")).toEqual([]);
    expect(calls.filter((c) => c.url.includes("pdt_300k_month") && c.method === "POST")).toEqual([]);
    expect(r.added).toHaveLength(others.length - 1);
    expect(r.added).not.toContain("300k:year INR");
    expect(r.kept).toBe(others.length - 1 + 1);
  });

  it("waits and retries when Dodo says too many requests, and treats a price that appeared meanwhile as added", async () => {
    let throttled = 0;
    const waits: number[] = [];
    const { calls, fake } = fakeDodo({
      status: (c) => {
        if (c.method === "POST" && c.body?.currency === "EUR" && throttled < 2) return (throttled++, 429);
        if (c.method === "POST" && c.body?.currency === "GBP") return 409;
        return null;
      },
    });
    const r = await syncDodoLocalPrices({ apiKey: "k", mode: "test", catalog: DEFAULT_CATALOG, products: PRODUCTS.slice(0, 1), fetch: fake, sleep: async (ms) => void waits.push(ms) });
    expect(waits).toEqual([2000, 4000]);
    expect(calls.filter((c) => c.body?.currency === "EUR")).toHaveLength(3);
    expect(r.added).toContain("300k:month GBP");
    expect(r.added).toHaveLength(80);
  });

  it("stops with Dodo's reason when a request is refused", async () => {
    const { fake } = fakeDodo({ status: (c) => (c.method === "PATCH" ? 403 : null) });
    await expect(syncDodoLocalPrices({ apiKey: "k", mode: "test", catalog: DEFAULT_CATALOG, products: PRODUCTS, fetch: fake, sleep: noSleep })).rejects.toThrow(
      new DodoLocalPricesError("turning on local prices for 300k:month failed with 403: TEST: forced"),
    );
  });
});
