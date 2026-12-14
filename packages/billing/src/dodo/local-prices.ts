/**
 * Puts LogBeam's local-currency prices (regional-prices.ts) on its Dodo products, as Dodo "localized prices" in
 * by-currency mode: each product gets one price per currency in DODO_CURRENCIES besides US dollars, the product's own
 * currency. Dodo then charges a buyer exactly that amount when the checkout's billing_currency is that currency (the
 * Adaptive Currency fee is not added on top when a localized price matches).
 *
 * Safe to run again, and it never changes a price already set: a currency the product lacks is added, and one whose
 * amount differs from regional-prices.ts is reported as a warning to fix in the Dodo dashboard (an amount someone
 * may already be paying stays what they agreed to).
 *
 * Run by products-cli.ts. Plain node runs it, so it imports only types and files without runtime imports.
 */
import type { BillingInterval, PlanCatalog } from "../plans.ts";
import { DODO_CURRENCIES, localPrice, type PriceCurrency } from "../regional-prices.ts";
import { dodoErrorReason } from "./api-shapes.ts";
import type { DodoProduct } from "./provider.ts";

const DODO_API_URL = { test: "https://test.dodopayments.com", live: "https://live.dodopayments.com" } as const;

/** Every currency a Dodo product should carry a localized price in, with its amount in minor units. */
export function localPriceSpecs(priceCents: Record<BillingInterval, number>, interval: BillingInterval): { currency: PriceCurrency; amount: number }[] {
  return [...DODO_CURRENCIES].filter((c) => c !== "usd").map((currency) => ({ currency, amount: localPrice(priceCents, interval, currency) }));
}

export interface LocalPricesResult {
  /** "300k:month INR" for each price added. */
  added: string[];
  /** How many prices were already there with the right amount. */
  kept: number;
  warnings: string[];
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);

export class DodoLocalPricesError extends Error {}

/**
 * Adds every missing localized price to every product. `pauseMs` waits between writes, and a 429 answer is retried
 * after a longer wait, so the run stays under Dodo's rate limit.
 */
export async function syncDodoLocalPrices(opts: {
  apiKey: string;
  mode: "test" | "live";
  catalog: PlanCatalog;
  products: readonly DodoProduct[];
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  pauseMs?: number;
}): Promise<LocalPricesResult> {
  const doFetch = opts.fetch ?? fetch;
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const base = DODO_API_URL[opts.mode];
  const headers = { authorization: `Bearer ${opts.apiKey}`, "content-type": "application/json" };

  /** One call, retried up to 4 times when Dodo says too many requests. */
  const call = async (method: string, path: string, body?: unknown): Promise<Response> => {
    for (let attempt = 0; ; attempt++) {
      const res = await doFetch(`${base}${path}`, { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
      if (res.status !== 429 || attempt >= 4) return res;
      await sleep(2000 * 2 ** attempt);
    }
  };

  const result: LocalPricesResult = { added: [], kept: 0, warnings: [] };
  for (const product of opts.products) {
    const plan = opts.catalog.plans.find((p) => p.id === product.planId);
    if (!plan) continue;
    const key = `${product.planId}:${product.interval}`;
    const path = `/products/${encodeURIComponent(product.productId)}`;

    const listed = await call("GET", `${path}/localized-prices`);
    if (!listed.ok) throw new DodoLocalPricesError(`listing local prices of ${key} failed with ${listed.status}: ${await dodoErrorReason(listed)}`);
    const body: unknown = await listed.json();
    const existing = new Map<string, number>();
    for (const item of isObj(body) && Array.isArray(body.items) ? body.items : []) {
      if (isObj(item) && typeof item.currency === "string" && typeof item.amount === "number") existing.set(item.currency.toLowerCase(), item.amount);
    }

    const missing = localPriceSpecs(plan.priceCents, product.interval).filter((spec) => {
      const amount = existing.get(spec.currency);
      if (amount === undefined) return true;
      if (amount === spec.amount) result.kept++;
      else result.warnings.push(`${key} (${product.productId}) costs ${amount} ${spec.currency.toUpperCase()} in Dodo, regional-prices.ts says ${spec.amount}`);
      return false;
    });
    if (missing.length === 0) continue;

    // A product with no localized price yet may have no pricing mode: by-currency mode makes Dodo look its prices up.
    if (existing.size === 0) {
      const res = await call("PATCH", path, { pricing_mode: "by_currency" });
      if (!res.ok) throw new DodoLocalPricesError(`turning on local prices for ${key} failed with ${res.status}: ${await dodoErrorReason(res)}`);
    }
    for (const spec of missing) {
      const res = await call("POST", `${path}/localized-prices`, { currency: spec.currency.toUpperCase(), amount: spec.amount });
      // 409: the price appeared since the listing (a run in parallel). It is there, which is what this run wanted.
      if (!res.ok && res.status !== 409) {
        throw new DodoLocalPricesError(`adding the ${spec.currency.toUpperCase()} price to ${key} failed with ${res.status}: ${await dodoErrorReason(res)}`);
      }
      result.added.push(`${key} ${spec.currency.toUpperCase()}`);
      if (opts.pauseMs) await sleep(opts.pauseMs);
    }
  }
  return result;
}
