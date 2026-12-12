/**
 * Creates the Polar products LogBeam sells: one subscription product per plan and interval, priced from the
 * catalog in US dollars and in every other currency Polar charges in (regional-prices.ts), and carrying the
 * catalog's free trial. Safe to run again: products are found by their metadata (logbeam_plan, logbeam_interval),
 * so a second run creates only what is missing. The one change it makes to a product already there is adding a
 * price in a currency it lacks; a price already set is never changed.
 *
 * Run by products-cli.ts (and the "Polar setup" GitHub workflow). Not exported from the package index: it is
 * an operator tool, not part of the app. Plain node runs it, so it imports only types and files without imports.
 */
import type { BillingInterval, Plan, PlanCatalog } from "../plans.ts";
import type { PolarProduct } from "./provider.ts";
import { localPrices, type PriceCurrency } from "../regional-prices.ts";
import { checkoutBody, POLAR_API_URL, polarErrorReason, type PolarMode } from "./api-shapes.ts";

export interface ProductSpec {
  planId: string;
  interval: BillingInterval;
  name: string;
  description: string;
  /** The US dollar price, in cents. */
  priceCents: number;
  /** Every currency's price, US dollars first, in each currency's minor units. */
  prices: { currency: PriceCurrency; amount: number }[];
  trialDays: number;
}

const INTERVALS: readonly BillingInterval[] = ["month", "year"];
const label = (i: BillingInterval) => (i === "month" ? "monthly" : "yearly");
const retention = (months: number) => (months % 12 === 0 ? `${months / 12} ${months === 12 ? "year" : "years"}` : `${months} months`);

const describe = (p: Plan) =>
  `${p.name} events a month, ${p.sites} sites, ${p.seats === 1 ? "1 seat" : `${p.seats} seats`}, ${retention(p.retentionMonths)} of data. Every feature included.`;

/** What should exist in Polar: every paid plan, billed monthly and yearly. */
export function productSpecs(catalog: PlanCatalog): ProductSpec[] {
  return catalog.plans.flatMap((p) =>
    INTERVALS.map((interval) => ({
      planId: p.id,
      interval,
      name: `LogBeam ${p.name} (${label(interval)})`,
      description: describe(p),
      priceCents: p.priceCents[interval],
      prices: localPrices(p.priceCents, interval),
      trialDays: catalog.trial.days,
    })),
  );
}

const priceBody = (p: { currency: string; amount: number }) => ({ amount_type: "fixed", price_amount: p.amount, price_currency: p.currency });

/** POST /v1/products/ body for one spec. Polar names must be 3 to 64 characters; ours are about 25. */
export function createProductBody(spec: ProductSpec) {
  return {
    name: spec.name,
    description: spec.description,
    recurring_interval: spec.interval,
    // US dollars first: the organization's default currency, which every product must have a price in.
    prices: spec.prices.map(priceBody),
    // The default trial, for checkouts made in Polar's dashboard. LogBeam's own checkouts always say how long.
    ...(spec.trialDays > 0 ? { trial_interval: "day", trial_interval_count: spec.trialDays } : {}),
    metadata: { logbeam_plan: spec.planId, logbeam_interval: spec.interval },
  };
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);

/** A Polar product already there, read from GET /v1/products/. */
interface Existing {
  productId: string;
  planId: string;
  interval: string;
  /** Its US dollar price, in cents. */
  priceCents: number | null;
  trialDays: number | null;
  /** The ids of its prices still in use (any kind, any currency): kept as they are when prices are added. */
  priceIds: string[];
  /** The currencies it already has a price in, lower case. */
  currencies: Set<string>;
}

function readExisting(item: unknown): Existing | null {
  if (!isObj(item) || typeof item.id !== "string") return null;
  const meta = isObj(item.metadata) ? item.metadata : {};
  if (typeof meta.logbeam_plan !== "string" || typeof meta.logbeam_interval !== "string") return null;
  const prices = Array.isArray(item.prices) ? item.prices.filter(isObj) : [];
  const live = prices.filter((p) => p.is_archived !== true && typeof p.id === "string");
  const currencyOf = (p: Obj) => (typeof p.price_currency === "string" ? p.price_currency.toLowerCase() : "usd");
  const fixed = live.find((p) => p.amount_type === "fixed" && currencyOf(p) === "usd");
  const priceCents = fixed && typeof fixed.price_amount === "number" ? fixed.price_amount : null;
  const trialDays = item.trial_interval === "day" && typeof item.trial_interval_count === "number" ? item.trial_interval_count : item.trial_interval == null ? 0 : null;
  return {
    productId: item.id,
    planId: meta.logbeam_plan,
    interval: meta.logbeam_interval,
    priceCents,
    trialDays,
    priceIds: live.map((p) => p.id as string),
    currencies: new Set(live.map(currencyOf)),
  };
}

export interface SyncResult {
  /** The POLAR_PRODUCTS value: every plan and interval, in catalog order. */
  products: PolarProduct[];
  created: string[];
  kept: string[];
  /** Products that were already there and got prices in the currencies they lacked: "300k:month (+125)". */
  pricesAdded: string[];
  /** Products found whose price or trial differs from the catalog. Left alone: fix them in the Polar dashboard. */
  warnings: string[];
}

export class PolarSetupError extends Error {}

/** Polar names a refused price by its place in the list ("prices.112"); this adds which currency that is. */
function nameThePrices(reason: string, prices: Record<string, unknown>[]): string {
  return reason.replace(/prices\.(\d+)/g, (m, n: string) => {
    const p = prices[Number(n)];
    const what = !p ? null : typeof p.price_currency === "string" ? p.price_currency.toUpperCase() : typeof p.id === "string" ? `existing ${p.id}` : null;
    return what ? `${m} (${what})` : m;
  });
}

const authHeaders = (token: string) => ({ authorization: `Bearer ${token}`, accept: "application/json", "content-type": "application/json" });

/** Finds or creates every product. Throws PolarSetupError on any API failure, with Polar's reason (never the token). */
export async function syncPolarProducts(opts: {
  accessToken: string;
  mode: PolarMode;
  catalog: PlanCatalog;
  fetch?: typeof fetch;
}): Promise<SyncResult> {
  const doFetch = opts.fetch ?? fetch;
  const base = POLAR_API_URL[opts.mode];
  const headers = authHeaders(opts.accessToken);

  const existing: Existing[] = [];
  for (let page = 1; page <= 50; page++) {
    const qs = new URLSearchParams({ is_recurring: "true", is_archived: "false", limit: "100", page: String(page) });
    const res = await doFetch(`${base}/v1/products/?${qs}`, { method: "GET", headers });
    if (!res.ok) {
      const hint = res.status === 401 ? ` (check the token, and that it was made in Polar ${opts.mode === "sandbox" ? "sandbox (sandbox.polar.sh)" : "production (polar.sh)"})` : "";
      throw new PolarSetupError(`listing products failed with ${res.status}${hint}: ${await polarErrorReason(res)}`);
    }
    const body: unknown = await res.json();
    const items = isObj(body) && Array.isArray(body.items) ? body.items : [];
    for (const item of items) {
      const e = readExisting(item);
      if (e) existing.push(e);
    }
    const maxPage = isObj(body) && isObj(body.pagination) && typeof body.pagination.max_page === "number" ? body.pagination.max_page : page;
    if (page >= maxPage || items.length === 0) break;
  }

  const result: SyncResult = { products: [], created: [], kept: [], pricesAdded: [], warnings: [] };
  for (const spec of productSpecs(opts.catalog)) {
    const key = `${spec.planId}:${spec.interval}`;
    const found = existing.find((e) => e.planId === spec.planId && e.interval === spec.interval);
    if (found) {
      result.products.push({ productId: found.productId, planId: spec.planId, interval: spec.interval });
      result.kept.push(key);
      if (found.priceCents !== null && found.priceCents !== spec.priceCents) {
        result.warnings.push(`${key} (${found.productId}) costs ${found.priceCents} cents in Polar, the catalog says ${spec.priceCents}`);
      }
      if (found.trialDays !== null && found.trialDays !== spec.trialDays) {
        result.warnings.push(`${key} (${found.productId}) has a ${found.trialDays}-day trial in Polar, the catalog says ${spec.trialDays}`);
      }
      const missing = spec.prices.filter((p) => !found.currencies.has(p.currency));
      if (missing.length > 0) {
        // Polar replaces the whole price list: every price in use goes back by id (unchanged), then the new ones.
        const body = { prices: [...found.priceIds.map((id) => ({ id })), ...missing.map(priceBody)] };
        const res = await doFetch(`${base}/v1/products/${encodeURIComponent(found.productId)}`, { method: "PATCH", headers, body: JSON.stringify(body) });
        if (!res.ok) throw new PolarSetupError(`adding prices to ${key} failed with ${res.status}: ${nameThePrices(await polarErrorReason(res), body.prices)}`);
        result.pricesAdded.push(`${key} (+${missing.length})`);
      }
      continue;
    }
    const create = createProductBody(spec);
    const res = await doFetch(`${base}/v1/products/`, { method: "POST", headers, body: JSON.stringify(create) });
    if (!res.ok) throw new PolarSetupError(`creating ${key} failed with ${res.status}: ${nameThePrices(await polarErrorReason(res), create.prices)}`);
    const body: unknown = await res.json();
    const productId = isObj(body) && typeof body.id === "string" ? body.id : null;
    if (!productId) throw new PolarSetupError(`creating ${key}: Polar's answer had no id`);
    result.products.push({ productId, planId: spec.planId, interval: spec.interval });
    result.created.push(key);
  }
  return result;
}

export type CheckoutCheck = { ok: true; url: string | null } | { ok: false; status: number; reason: string };

/**
 * Opens one checkout exactly as the app does (first plan, monthly, with the trial) and reports whether Polar
 * accepted it. The session is never paid and simply expires. Proves the token, its scopes and the products
 * before a customer finds out.
 */
export async function checkCheckout(opts: {
  accessToken: string;
  mode: PolarMode;
  product: PolarProduct;
  trialDays: number;
  customerEmail: string;
  successUrl: string;
  /** Opens it in this currency instead of the default one, to look at a local price. */
  currency?: PriceCurrency;
  fetch?: typeof fetch;
}): Promise<CheckoutCheck> {
  const doFetch = opts.fetch ?? fetch;
  const res = await doFetch(`${POLAR_API_URL[opts.mode]}/v1/checkouts/`, {
    method: "POST",
    headers: authHeaders(opts.accessToken),
    body: JSON.stringify(
      checkoutBody({
        productId: opts.product.productId,
        customerEmail: opts.customerEmail,
        successUrl: opts.successUrl,
        trialDays: opts.trialDays,
        currency: opts.currency,
        // Not a workspace: if this session were ever completed, the webhook would find no workspace and skip it.
        metadata: { workspace_id: "setup-check", plan_id: opts.product.planId, interval: opts.product.interval },
      }),
    ),
  });
  if (res.ok) {
    const body: unknown = await res.json().catch(() => null);
    return { ok: true, url: isObj(body) && typeof body.url === "string" ? body.url : null };
  }
  return { ok: false, status: res.status, reason: await polarErrorReason(res) };
}
