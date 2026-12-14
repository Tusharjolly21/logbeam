/**
 * Creates the Dodo products LogBeam sells: one subscription product per plan and interval, priced from the
 * catalog and carrying the catalog's free trial. Safe to run again: products are found by their metadata
 * (logbeam_plan, logbeam_interval), so a second run creates only what is missing and changes nothing else.
 *
 * Run by products-cli.ts (and the "Dodo setup" GitHub workflow). Not exported from the package index: it is
 * an operator tool, not part of the app.
 */
import type { BillingInterval, Plan, PlanCatalog } from "../plans.ts";
import type { DodoProduct } from "./provider.ts";
import { checkoutBody, dodoErrorReason } from "./api-shapes.ts";

export const DODO_API_URL = { test: "https://test.dodopayments.com", live: "https://live.dodopayments.com" } as const;

export interface ProductSpec {
  planId: string;
  interval: BillingInterval;
  name: string;
  description: string;
  priceCents: number;
  trialDays: number;
}

const INTERVALS: readonly BillingInterval[] = ["month", "year"];
const label = (i: BillingInterval) => (i === "month" ? "monthly" : "yearly");
const retention = (months: number) => (months % 12 === 0 ? `${months / 12} ${months === 12 ? "year" : "years"}` : `${months} months`);

const describe = (p: Plan) =>
  `${p.name} events a month, ${p.sites} sites, ${p.seats === 1 ? "1 seat" : `${p.seats} seats`}, ${retention(p.retentionMonths)} of data. Every feature included.`;

/** What should exist in Dodo: every paid plan, billed monthly and yearly. */
export function productSpecs(catalog: PlanCatalog): ProductSpec[] {
  return catalog.plans.flatMap((p) =>
    INTERVALS.map((interval) => ({
      planId: p.id,
      interval,
      name: `LogBeam ${p.name} (${label(interval)})`,
      description: describe(p),
      priceCents: p.priceCents[interval],
      trialDays: catalog.trial.days,
    })),
  );
}

/** POST /products body for one spec. */
export function createProductBody(spec: ProductSpec) {
  return {
    name: spec.name,
    description: spec.description,
    tax_category: "saas",
    price: {
      type: "recurring_price",
      price: spec.priceCents,
      currency: "USD",
      purchasing_power_parity: false,
      payment_frequency_count: 1,
      payment_frequency_interval: spec.interval === "month" ? "Month" : "Year",
      // How long the subscription runs before it ends on its own: Dodo's maximum, so it renews until cancelled.
      // (A period equal to the billing interval would expire after one charge.)
      subscription_period_count: 20,
      subscription_period_interval: "Year",
      trial_period_days: spec.trialDays,
      // The trial needs a card: Dodo saves it with a $0 authorization at checkout and charges it when the trial ends.
      trial_payment_method_optional: false,
    },
    // Local-currency prices are added after creation (local-prices.ts); by-currency mode makes Dodo look them up.
    pricing_mode: "by_currency",
    metadata: { logbeam_plan: spec.planId, logbeam_interval: spec.interval },
  };
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);

/** A Dodo product already there, read from GET /products. */
interface Existing {
  productId: string;
  planId: string;
  interval: string;
  priceCents: number | null;
  trialDays: number | null;
}

function readExisting(item: unknown): Existing | null {
  if (!isObj(item) || typeof item.product_id !== "string") return null;
  const meta = isObj(item.metadata) ? item.metadata : {};
  if (typeof meta.logbeam_plan !== "string" || typeof meta.logbeam_interval !== "string") return null;
  const detail = isObj(item.price_detail) ? item.price_detail : {};
  const price = typeof detail.price === "number" ? detail.price : typeof item.price === "number" ? item.price : null;
  const trial = typeof detail.trial_period_days === "number" ? detail.trial_period_days : null;
  return { productId: item.product_id, planId: meta.logbeam_plan, interval: meta.logbeam_interval, priceCents: price, trialDays: trial };
}

export interface SyncResult {
  /** The DODO_PRODUCTS value: every plan and interval, in catalog order. */
  products: DodoProduct[];
  created: string[];
  kept: string[];
  /** Products found whose price or trial differs from the catalog. Left alone: fix them in the Dodo dashboard. */
  warnings: string[];
}

export class DodoSetupError extends Error {}

/** Finds or creates every product. Throws DodoSetupError on any API failure; the response body is never echoed. */
export async function syncDodoProducts(opts: {
  apiKey: string;
  mode: "test" | "live";
  catalog: PlanCatalog;
  fetch?: typeof fetch;
}): Promise<SyncResult> {
  const doFetch = opts.fetch ?? fetch;
  const base = DODO_API_URL[opts.mode];
  const headers = { authorization: `Bearer ${opts.apiKey}`, "content-type": "application/json" };

  const existing: Existing[] = [];
  for (let page = 0; ; page++) {
    const qs = new URLSearchParams({ recurring: "true", archived: "false", page_size: "100", page_number: String(page) });
    const res = await doFetch(`${base}/products?${qs}`, { method: "GET", headers });
    if (!res.ok) throw new DodoSetupError(`listing products failed with ${res.status}${res.status === 401 ? " (check the API key and that it is a " + opts.mode + " mode key)" : ""}`);
    const body: unknown = await res.json();
    const items = isObj(body) && Array.isArray(body.items) ? body.items : [];
    for (const item of items) {
      const e = readExisting(item);
      if (e) existing.push(e);
    }
    if (items.length < 100 || page >= 50) break;
  }

  const result: SyncResult = { products: [], created: [], kept: [], warnings: [] };
  for (const spec of productSpecs(opts.catalog)) {
    const key = `${spec.planId}:${spec.interval}`;
    const found = existing.find((e) => e.planId === spec.planId && e.interval === spec.interval);
    if (found) {
      result.products.push({ productId: found.productId, planId: spec.planId, interval: spec.interval });
      result.kept.push(key);
      if (found.priceCents !== null && found.priceCents !== spec.priceCents) {
        result.warnings.push(`${key} (${found.productId}) costs ${found.priceCents} cents in Dodo, the catalog says ${spec.priceCents}`);
      }
      if (found.trialDays !== null && found.trialDays !== spec.trialDays) {
        result.warnings.push(`${key} (${found.productId}) has a ${found.trialDays}-day trial in Dodo, the catalog says ${spec.trialDays}`);
      }
      continue;
    }
    const res = await doFetch(`${base}/products`, { method: "POST", headers, body: JSON.stringify(createProductBody(spec)) });
    if (!res.ok) throw new DodoSetupError(`creating ${key} failed with ${res.status}`);
    const body: unknown = await res.json();
    const productId = isObj(body) && typeof body.product_id === "string" ? body.product_id : null;
    if (!productId) throw new DodoSetupError(`creating ${key}: Dodo's answer had no product_id`);
    result.products.push({ productId, planId: spec.planId, interval: spec.interval });
    result.created.push(key);
  }
  return result;
}

export type CheckoutCheck = { ok: true } | { ok: false; status: number; reason: string };

/**
 * Opens one checkout exactly as the app does (first plan, monthly, with the trial) and reports whether Dodo
 * accepted it. The session is never paid and simply expires. Proves the key, the products and the account
 * (live mode needs a verified business) before a customer finds out.
 */
export async function checkCheckout(opts: {
  apiKey: string;
  mode: "test" | "live";
  product: DodoProduct;
  trialDays: number;
  customerEmail: string;
  returnUrl: string;
  /** Charge in this currency from this country, as the app does for a buyer abroad. Left out: plain US dollars. */
  currency?: string;
  country?: string;
  fetch?: typeof fetch;
}): Promise<CheckoutCheck> {
  const doFetch = opts.fetch ?? fetch;
  const res = await doFetch(`${DODO_API_URL[opts.mode]}/checkouts`, {
    method: "POST",
    headers: { authorization: `Bearer ${opts.apiKey}`, "content-type": "application/json" },
    body: JSON.stringify(
      checkoutBody({
        productId: opts.product.productId,
        customerEmail: opts.customerEmail,
        returnUrl: opts.returnUrl,
        trialDays: opts.trialDays,
        // Not a workspace: if this session were ever completed, the webhook would find no workspace and skip it.
        metadata: { workspace_id: "setup-check", plan_id: opts.product.planId, interval: opts.product.interval },
        currency: opts.currency,
        country: opts.country,
      }),
    ),
  });
  if (res.ok) return { ok: true };
  return { ok: false, status: res.status, reason: await dodoErrorReason(res) };
}
