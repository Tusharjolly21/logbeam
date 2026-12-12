import { describe, expect, it } from "vitest";
import { DEFAULT_CATALOG } from "../plans";
import { checkCheckout, createProductBody, PolarSetupError, productSpecs, syncPolarProducts } from "./products";

type Call = { url: string; method: string; body: unknown; auth: string | undefined };

/** A fake Polar with some products already there. Records every call. */
function fakePolar(opts: { existing?: unknown[]; failOn?: { method: string; status: number; body?: unknown } } = {}) {
  const calls: Call[] = [];
  let n = 0;
  const fake = (async (url: string, init: RequestInit) => {
    const method = init.method ?? "GET";
    calls.push({ url, method, body: init.body ? JSON.parse(init.body as string) : undefined, auth: (init.headers as Record<string, string>).authorization });
    if (opts.failOn?.method === method) return new Response(JSON.stringify(opts.failOn.body ?? {}), { status: opts.failOn.status });
    if (method === "GET") return new Response(JSON.stringify({ items: opts.existing ?? [], pagination: { total_count: (opts.existing ?? []).length, max_page: 1 } }));
    return new Response(JSON.stringify({ id: `prod-new-${++n}` }), { status: 201 });
  }) as unknown as typeof fetch;
  return { calls, fake };
}

const listed = (planId: string, interval: "month" | "year", over: Record<string, unknown> = {}) => ({
  id: `prod-${planId}-${interval}`,
  metadata: { logbeam_plan: planId, logbeam_interval: interval },
  recurring_interval: interval,
  trial_interval: "day",
  trial_interval_count: 14,
  prices: [{ amount_type: "fixed", price_amount: DEFAULT_CATALOG.plans.find((p) => p.id === planId)!.priceCents[interval], price_currency: "usd", is_archived: false }],
  ...over,
});

describe("Polar product specs", () => {
  it("covers every plan monthly and yearly, priced from the catalog, with the trial", () => {
    const specs = productSpecs(DEFAULT_CATALOG);
    expect(specs).toHaveLength(12);
    expect(specs[0]).toMatchObject({ planId: "300k", interval: "month", name: "LogBeam 300K (monthly)", priceCents: 900, trialDays: 14 });
  });

  it("builds a recurring USD product with a 14-day default trial and LogBeam metadata", () => {
    expect(createProductBody(productSpecs(DEFAULT_CATALOG)[1]!)).toEqual({
      name: "LogBeam 300K (yearly)",
      description: "300K events a month, 5 sites, 1 seat, 1 year of data. Every feature included.",
      recurring_interval: "year",
      prices: [{ amount_type: "fixed", price_amount: 9000, price_currency: "usd" }],
      trial_interval: "day",
      trial_interval_count: 14,
      metadata: { logbeam_plan: "300k", logbeam_interval: "year" },
    });
    expect(createProductBody({ ...productSpecs(DEFAULT_CATALOG)[0]!, trialDays: 0 })).not.toHaveProperty("trial_interval");
  });

  it("keeps every name within Polar's 64 characters", () => {
    for (const s of productSpecs(DEFAULT_CATALOG)) expect(s.name.length).toBeLessThanOrEqual(64);
  });
});

describe("syncPolarProducts", () => {
  it("creates all twelve in an empty organization and returns POLAR_PRODUCTS in catalog order", async () => {
    const { calls, fake } = fakePolar();
    const r = await syncPolarProducts({ accessToken: "polar_oat_x", mode: "sandbox", catalog: DEFAULT_CATALOG, fetch: fake });
    expect(calls[0]).toMatchObject({ method: "GET", auth: "Bearer polar_oat_x", url: "https://sandbox-api.polar.sh/v1/products/?is_recurring=true&is_archived=false&limit=100&page=1" });
    expect(calls.filter((c) => c.method === "POST")).toHaveLength(12);
    expect(calls[1]!.url).toBe("https://sandbox-api.polar.sh/v1/products/");
    expect(r.products[0]).toEqual({ productId: "prod-new-1", planId: "300k", interval: "month" });
    expect(r.products.map((p) => `${p.planId}:${p.interval}`)).toEqual(productSpecs(DEFAULT_CATALOG).map((s) => `${s.planId}:${s.interval}`));
  });

  it("keeps what exists, creates only what is missing, and ignores products that are not LogBeam's", async () => {
    const { calls, fake } = fakePolar({ existing: [listed("300k", "month"), listed("1m", "year"), { id: "prod-other", metadata: {} }] });
    const r = await syncPolarProducts({ accessToken: "t", mode: "production", catalog: DEFAULT_CATALOG, fetch: fake });
    expect(calls[0]!.url.startsWith("https://api.polar.sh/")).toBe(true);
    expect(r.kept).toEqual(["300k:month", "1m:year"]);
    expect(r.created).toHaveLength(10);
    expect(r.products[0]!.productId).toBe("prod-300k-month");
    expect(r.warnings).toEqual([]);
  });

  it("warns about a product whose price or trial differs from the catalog, without changing it", async () => {
    const off = listed("300k", "month", { trial_interval_count: 7, prices: [{ amount_type: "fixed", price_amount: 1000, price_currency: "usd" }] });
    const { calls, fake } = fakePolar({ existing: [off, listed("1m", "month", { trial_interval: null, trial_interval_count: null })] });
    const r = await syncPolarProducts({ accessToken: "t", mode: "sandbox", catalog: DEFAULT_CATALOG, fetch: fake });
    expect(r.warnings).toEqual([
      "300k:month (prod-300k-month) costs 1000 cents in Polar, the catalog says 900",
      "300k:month (prod-300k-month) has a 7-day trial in Polar, the catalog says 14",
      "1m:month (prod-1m-month) has a 0-day trial in Polar, the catalog says 14",
    ]);
    expect(calls.some((c) => c.method !== "GET" && c.method !== "POST")).toBe(false);
  });

  it("reads every page Polar reports", async () => {
    let gets = 0;
    const fake = (async (_url: string, init: RequestInit) => {
      if ((init.method ?? "GET") === "GET") {
        gets++;
        return new Response(JSON.stringify({ items: gets === 1 ? [{ id: "x", metadata: {} }] : [listed("300k", "month")], pagination: { total_count: 2, max_page: 2 } }));
      }
      return new Response(JSON.stringify({ id: "prod-new" }), { status: 201 });
    }) as unknown as typeof fetch;
    const r = await syncPolarProducts({ accessToken: "t", mode: "sandbox", catalog: DEFAULT_CATALOG, fetch: fake });
    expect(gets).toBe(2);
    expect(r.kept).toEqual(["300k:month"]);
  });

  it("fails clearly on a bad token or a refused create", async () => {
    await expect(syncPolarProducts({ accessToken: "t", mode: "sandbox", catalog: DEFAULT_CATALOG, fetch: fakePolar({ failOn: { method: "GET", status: 401 } }).fake }))
      .rejects.toThrow(new PolarSetupError("listing products failed with 401 (check the token, and that it was made in Polar sandbox (sandbox.polar.sh)): no reason given"));
    await expect(syncPolarProducts({ accessToken: "t", mode: "sandbox", catalog: DEFAULT_CATALOG, fetch: fakePolar({ failOn: { method: "POST", status: 403, body: { error: "InsufficientScope", detail: "products:write" } } }).fake }))
      .rejects.toThrow("creating 300k:month failed with 403: InsufficientScope: products:write");
  });
});

describe("checkCheckout", () => {
  const product = { productId: "prod-300k-month", planId: "300k", interval: "month" as const };
  const opts = { accessToken: "t", mode: "production" as const, product, trialDays: 14, customerEmail: "hello@logbeam.io", successUrl: "https://logbeam.io/billing" };

  it("opens a checkout the way the app does, tied to no workspace", async () => {
    const calls: { url: string; body: unknown }[] = [];
    const fake = (async (url: string, init: RequestInit) => {
      calls.push({ url, body: JSON.parse(init.body as string) });
      return new Response(JSON.stringify({ url: "https://buy.polar.sh/x" }), { status: 201 });
    }) as unknown as typeof fetch;
    expect(await checkCheckout({ ...opts, fetch: fake })).toEqual({ ok: true });
    expect(calls).toEqual([{
      url: "https://api.polar.sh/v1/checkouts/",
      body: {
        products: ["prod-300k-month"], customer_email: "hello@logbeam.io", success_url: "https://logbeam.io/billing",
        allow_trial: true, trial_interval: "day", trial_interval_count: 14, metadata: { workspace_id: "setup-check", plan_id: "300k", interval: "month" },
      },
    }]);
  });

  it("reports Polar's status and reason when it refuses", async () => {
    const fake = (async () => new Response(JSON.stringify({ error: "NotPermitted", detail: "Organization is under review" }), { status: 403 })) as unknown as typeof fetch;
    expect(await checkCheckout({ ...opts, fetch: fake })).toEqual({ ok: false, status: 403, reason: "NotPermitted: Organization is under review" });
  });
});
