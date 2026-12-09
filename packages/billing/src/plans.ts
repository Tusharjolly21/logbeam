export type BillingInterval = "month" | "year";

/** A plan is a volume tier. Every plan has every feature; plans differ only in these limits. */
export interface Plan {
  id: string;
  name: string;
  /** Billable events per calendar month, pooled across all sites in the workspace. */
  monthlyEvents: number;
  sites: number;
  seats: number;
  retentionMonths: number;
  /** Prices in US cents. Display only: the charged price lives in the payment provider's product. */
  priceCents: Record<BillingInterval, number>;
}

export interface PlanCatalog {
  /** Paid plans, smallest first. */
  readonly plans: readonly Plan[];
  /**
   * Free trial a workspace gets once, on the plan it picks at checkout. The customer enters a card at the
   * payment provider's checkout first; nothing is charged until the trial ends, then the plan renews as paid.
   */
  readonly trial: { readonly days: number };
  /** Optional permanent free plan used when there is no paid or trial entitlement. Undefined means "no free tier". */
  readonly free?: Plan;
}

export class CatalogError extends Error {}

/** Validates a catalog so a bad config fails at boot, not at checkout. */
export function createCatalog(input: { plans: Plan[]; trial: { days: number }; free?: Plan }): PlanCatalog {
  const all = input.free ? [...input.plans, input.free] : input.plans;
  if (input.plans.length === 0) throw new CatalogError("catalog needs at least one paid plan");
  const ids = new Set<string>();
  for (const p of all) {
    if (!/^[a-z0-9_-]+$/.test(p.id)) throw new CatalogError(`invalid plan id "${p.id}"`);
    if (ids.has(p.id)) throw new CatalogError(`duplicate plan id "${p.id}"`);
    ids.add(p.id);
    for (const n of [p.monthlyEvents, p.sites, p.seats, p.retentionMonths, p.priceCents.month, p.priceCents.year]) {
      if (!Number.isInteger(n) || n < 0) throw new CatalogError(`plan "${p.id}" has a non-integer or negative limit or price`);
    }
  }
  for (let i = 1; i < input.plans.length; i++) {
    if (input.plans[i]!.monthlyEvents <= input.plans[i - 1]!.monthlyEvents) throw new CatalogError("paid plans must be ordered by increasing monthlyEvents");
  }
  if (!Number.isInteger(input.trial.days) || input.trial.days < 0) throw new CatalogError("trial days must be a non-negative integer");
  return Object.freeze({ plans: Object.freeze([...input.plans]), trial: Object.freeze({ days: input.trial.days }), ...(input.free ? { free: input.free } : {}) });
}

export function findPlan(catalog: PlanCatalog, id: string): Plan | undefined {
  return catalog.plans.find((p) => p.id === id) ?? (catalog.free?.id === id ? catalog.free : undefined);
}

/** A plan and how often it is billed: what one provider product stands for. */
export interface PlanChoice {
  planId: string;
  interval: BillingInterval;
}

export type PlanChangeKind = "upgrade" | "downgrade" | "same";

/**
 * Whether moving between two paid plans gives the customer more or less. More monthly events is an upgrade;
 * at equal events, yearly billing is an upgrade over monthly (a longer commitment paid up front).
 * Returns null when either plan is not in the catalog.
 */
export function classifyPlanChange(catalog: PlanCatalog, from: PlanChoice, to: PlanChoice): PlanChangeKind | null {
  const a = catalog.plans.find((p) => p.id === from.planId);
  const b = catalog.plans.find((p) => p.id === to.planId);
  if (!a || !b) return null;
  if (b.monthlyEvents !== a.monthlyEvents) return b.monthlyEvents > a.monthlyEvents ? "upgrade" : "downgrade";
  if (from.interval === to.interval) return "same";
  return to.interval === "year" ? "upgrade" : "downgrade";
}

const tier = (id: string, name: string, monthlyEvents: number, month: number, sites: number, seats: number, retentionMonths: number): Plan => ({
  id, name, monthlyEvents, sites, seats, retentionMonths, priceCents: { month, year: month * 10 },
});

/**
 * Launch pricing from docs/spec/v1.md section 5. Yearly = 10 x monthly (2 months free).
 * 14-day trial with a card: two full weeks of data shows a site's weekly pattern before the first charge.
 */
export const DEFAULT_CATALOG: PlanCatalog = createCatalog({
  plans: [
    tier("300k", "300K", 300_000, 900, 5, 1, 12),
    tier("1m", "1M", 1_000_000, 1500, 5, 1, 12),
    tier("2m", "2M", 2_000_000, 2900, 20, 10, 24),
    tier("5m", "5M", 5_000_000, 4900, 20, 10, 24),
    tier("10m", "10M", 10_000_000, 7900, 50, 30, 48),
    tier("20m", "20M", 20_000_000, 14900, 50, 30, 48),
  ],
  trial: { days: 14 },
});
