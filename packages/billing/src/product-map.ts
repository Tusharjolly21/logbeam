import type { BillingInterval, PlanCatalog } from "./plans";

/** One payment provider product per plan and interval: what the provider charges for a plan, billed monthly or yearly. */
export interface ProviderProduct {
  productId: string;
  planId: string;
  interval: BillingInterval;
}

/**
 * Parses a provider's products env value (DODO_PRODUCTS, POLAR_PRODUCTS): a JSON array of
 * { productId, planId, interval }. Throws on bad config, naming the variable, so a mistake fails at boot.
 */
export function parseProductMap(json: string, envName: string): ProviderProduct[] {
  const raw: unknown = JSON.parse(json);
  if (!Array.isArray(raw)) throw new Error(`${envName} must be a JSON array`);
  const seen = new Set<string>();
  return raw.map((p, i) => {
    const r = p as Partial<ProviderProduct>;
    if (typeof r.productId !== "string" || !r.productId || typeof r.planId !== "string" || (r.interval !== "month" && r.interval !== "year")) {
      throw new Error(`${envName}[${i}] needs productId, planId and interval ("month" or "year")`);
    }
    const key = `${r.planId}:${r.interval}`;
    if (seen.has(key)) throw new Error(`${envName} has two products for ${key}`);
    seen.add(key);
    return { productId: r.productId, planId: r.planId, interval: r.interval };
  });
}

/** "plan:interval" keys of catalog plans that have no product, in catalog order. Empty when every plan can be sold. */
export function missingProducts(catalog: PlanCatalog, products: readonly ProviderProduct[]): string[] {
  return catalog.plans.flatMap((p) =>
    (["month", "year"] as const).filter((i) => !products.some((x) => x.planId === p.id && x.interval === i)).map((i) => `${p.id}:${i}`),
  );
}
