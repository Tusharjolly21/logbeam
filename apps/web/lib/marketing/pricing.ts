import type { BillingInterval, Plan, PlanCatalog } from "@logbeam/billing";
import { formatPrice } from "../billing-view";

export { formatPrice };

/** One rung of the public price ladder, ready to show. Built on the server from the billing catalog, so the page never drifts from what checkout charges. */
export interface PriceTier {
  id: string;
  /** "300K", "1M". */
  events: string;
  monthlyEvents: number;
  sites: number;
  seats: number;
  /** "1 year", "4 years". */
  retention: string;
  /** US cents: the amount charged each interval, and that amount spread over its months. */
  price: Record<BillingInterval, { totalCents: number; perMonthCents: number }>;
}

export interface PricingView {
  tiers: PriceTier[];
  trialDays: number;
  /** Months free when paying yearly, e.g. 2. */
  yearlyMonthsFree: number;
  /** Cheapest monthly price, for "from $9". */
  fromPrice: string;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** "1 year" for whole years, else "18 months". */
export function retentionLabel(months: number): string {
  return months % 12 === 0 ? plural(months / 12, "year") : plural(months, "month");
}

function tier(plan: Plan): PriceTier {
  const yearlyPerMonth = Math.round(plan.priceCents.year / 12);
  return {
    id: plan.id,
    events: plan.name,
    monthlyEvents: plan.monthlyEvents,
    sites: plan.sites,
    seats: plan.seats,
    retention: retentionLabel(plan.retentionMonths),
    price: {
      month: { totalCents: plan.priceCents.month, perMonthCents: plan.priceCents.month },
      year: { totalCents: plan.priceCents.year, perMonthCents: yearlyPerMonth },
    },
  };
}

/** The paid plans as the landing page shows them, smallest first. */
export function pricingView(catalog: PlanCatalog): PricingView {
  const first = catalog.plans[0]!;
  const free = first.priceCents.month === 0 ? 0 : Math.round((first.priceCents.month * 12 - first.priceCents.year) / first.priceCents.month);
  return {
    tiers: catalog.plans.map(tier),
    trialDays: catalog.trial.days,
    yearlyMonthsFree: Math.max(0, free),
    fromPrice: formatPrice(first.priceCents.month),
  };
}
