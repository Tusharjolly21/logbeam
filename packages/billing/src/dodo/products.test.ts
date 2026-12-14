import { describe, expect, it } from "vitest";
import { DEFAULT_CATALOG } from "../plans";
import { checkCheckout, createProductBody, DodoSetupError, productSpecs, syncDodoProducts } from "./products";

type Call = { url: string; method: string; body: unknown; auth: string | undefined };

/** A fake Dodo with some products already there. Records every call. */
function fakeDodo(opts: { existing?: unknown[]; failOn?: { method: string; status: number } } = {}) {
  const calls: Call[] = [];
  let n = 0;
  const fake = (async (url: string, init: RequestInit) => {
    const method = init.method ?? "GET";
    calls.push({ url, method, body: init.body ? JSON.parse(init.body as string) : undefined, auth: (init.headers as Record<string, string>).authorization });
    if (opts.failOn?.method === method) return new Response("{}", { status: opts.failOn.status });
    if (method === "GET") return new Response(JSON.stringify({ items: opts.existing ?? [] }));
    return new Response(JSON.stringify({ product_id: `pdt_new_${++n}` }));
  }) as unknown as typeof fetch;
  return { calls, fake };
}

const listed = (planId: string, interval: string, over: Record<string, unknown> = {}) => ({
  product_id: `pdt_${planId}_${interval}`,
  metadata: { logbeam_plan: planId, logbeam_interval: interval },
  price_detail: { price: DEFAULT_CATALOG.plans.find((p) => p.id === planId)!.priceCents[interval as "month" | "year"], trial_period_days: 14 },
  ...over,
});

describe("Dodo product specs", () => {
  it("covers every plan monthly and yearly, priced from the catalog, with the trial", () => {
    const specs = productSpecs(DEFAULT_CATALOG);
    expect(specs).toHaveLength(12);
    expect(specs[0]).toEqual({
      planId: "300k", interval: "month", name: "LogBeam 300K (monthly)", priceCents: 900, trialDays: 14,
      description: "300K events a month, 5 sites, 1 seat, 1 year of data. Every feature included.",
    });
    expect(specs[5]).toMatchObject({ planId: "2m", interval: "year", name: "LogBeam 2M (yearly)", priceCents: 29_000 });
    expect(specs[5]!.description).toContain("10 seats, 2 years of data");
  });

  it("builds a recurring USD SaaS price that renews until cancelled and needs a card for the trial", () => {
    expect(createProductBody(productSpecs(DEFAULT_CATALOG)[1]!)).toEqual({
      name: "LogBeam 300K (yearly)",
      description: "300K events a month, 5 sites, 1 seat, 1 year of data. Every feature included.",
      tax_category: "saas",
      price: {
        type: "recurring_price", price: 9000, currency: "USD", purchasing_power_parity: false,
        payment_frequency_count: 1, payment_frequency_interval: "Year",
        subscription_period_count: 20, subscription_period_interval: "Year",
        trial_period_days: 14, trial_payment_method_optional: false,
      },
      pricing_mode: "by_currency",
      metadata: { logbeam_plan: "300k", logbeam_interval: "year" },
    });
  });
});

describe("syncDodoProducts", () => {
  it("creates all twelve in an empty account and returns DODO_PRODUCTS in catalog order", async () => {
    const { calls, fake } = fakeDodo();
    const r = await syncDodoProducts({ apiKey: "test_key", mode: "test", catalog: DEFAULT_CATALOG, fetch: fake });
    expect(calls[0]).toMatchObject({ method: "GET", auth: "Bearer test_key" });
    expect(calls[0]!.url).toBe("https://test.dodopayments.com/products?recurring=true&archived=false&page_size=100&page_number=0");
    expect(calls.filter((c) => c.method === "POST")).toHaveLength(12);
    expect(calls[1]!.url).toBe("https://test.dodopayments.com/products");
    expect(r.created).toHaveLength(12);
    expect(r.products[0]).toEqual({ productId: "pdt_new_1", planId: "300k", interval: "month" });
    expect(r.products.map((p) => `${p.planId}:${p.interval}`)).toEqual(productSpecs(DEFAULT_CATALOG).map((s) => `${s.planId}:${s.interval}`));
  });

  it("keeps what exists, creates only what is missing, and ignores products that are not LogBeam's", async () => {
    const { calls, fake } = fakeDodo({ existing: [listed("300k", "month"), listed("1m", "year"), { product_id: "pdt_other", metadata: {} }] });
    const r = await syncDodoProducts({ apiKey: "k", mode: "live", catalog: DEFAULT_CATALOG, fetch: fake });
    expect(calls[0]!.url.startsWith("https://live.dodopayments.com/")).toBe(true);
    expect(r.kept).toEqual(["300k:month", "1m:year"]);
    expect(r.created).toHaveLength(10);
    expect(r.products[0]!.productId).toBe("pdt_300k_month");
    expect(r.warnings).toEqual([]);
  });

  it("warns about a product whose price or trial differs from the catalog, without changing it", async () => {
    const { calls, fake } = fakeDodo({ existing: [listed("300k", "month", { price_detail: { price: 1000, trial_period_days: 7 } })] });
    const r = await syncDodoProducts({ apiKey: "k", mode: "test", catalog: DEFAULT_CATALOG, fetch: fake });
    expect(r.warnings).toEqual([
      "300k:month (pdt_300k_month) costs 1000 cents in Dodo, the catalog says 900",
      "300k:month (pdt_300k_month) has a 7-day trial in Dodo, the catalog says 14",
    ]);
    expect(calls.some((c) => c.method !== "GET" && c.method !== "POST")).toBe(false);
  });

  it("reads every page of a long product list", async () => {
    const page = Array.from({ length: 100 }, (_, i) => ({ product_id: `pdt_x${i}`, metadata: {} }));
    let gets = 0;
    const fake = (async (_url: string, init: RequestInit) => {
      if ((init.method ?? "GET") === "GET") return new Response(JSON.stringify({ items: gets++ === 0 ? page : [listed("300k", "month")] }));
      return new Response(JSON.stringify({ product_id: "pdt_new" }));
    }) as unknown as typeof fetch;
    const r = await syncDodoProducts({ apiKey: "k", mode: "test", catalog: DEFAULT_CATALOG, fetch: fake });
    expect(gets).toBe(2);
    expect(r.kept).toEqual(["300k:month"]);
  });

  it("fails clearly on a bad key or a refused create, without echoing Dodo's answer", async () => {
    await expect(syncDodoProducts({ apiKey: "k", mode: "test", catalog: DEFAULT_CATALOG, fetch: fakeDodo({ failOn: { method: "GET", status: 401 } }).fake }))
      .rejects.toThrow(new DodoSetupError("listing products failed with 401 (check the API key and that it is a test mode key)"));
    await expect(syncDodoProducts({ apiKey: "k", mode: "test", catalog: DEFAULT_CATALOG, fetch: fakeDodo({ failOn: { method: "POST", status: 422 } }).fake }))
      .rejects.toThrow("creating 300k:month failed with 422");
  });
});

describe("checkCheckout", () => {
  const product = { productId: "pdt_300k_month", planId: "300k", interval: "month" as const };
  const opts = { apiKey: "k", mode: "live" as const, product, trialDays: 14, customerEmail: "hello@logbeam.io", returnUrl: "https://logbeam.io/billing" };

  it("opens a checkout the way the app does, tied to no workspace", async () => {
    const calls: { url: string; body: unknown }[] = [];
    const fake = (async (url: string, init: RequestInit) => {
      calls.push({ url, body: JSON.parse(init.body as string) });
      return new Response(JSON.stringify({ checkout_url: "https://checkout.dodopayments.com/x" }));
    }) as unknown as typeof fetch;
    expect(await checkCheckout({ ...opts, fetch: fake })).toEqual({ ok: true });
    expect(calls).toEqual([{
      url: "https://live.dodopayments.com/checkouts",
      body: {
        product_cart: [{ product_id: "pdt_300k_month", quantity: 1 }], customer: { email: "hello@logbeam.io" }, return_url: "https://logbeam.io/billing",
        subscription_data: { trial_period_days: 14 }, metadata: { workspace_id: "setup-check", plan_id: "300k", interval: "month" },
      },
    }]);
  });

  it("reports Dodo's status and reason when it refuses", async () => {
    const fake = (async () => new Response(JSON.stringify({ message: "Complete business verification to accept live payments" }), { status: 422 })) as unknown as typeof fetch;
    expect(await checkCheckout({ ...opts, fetch: fake })).toEqual({ ok: false, status: 422, reason: "Complete business verification to accept live payments" });
  });
});
