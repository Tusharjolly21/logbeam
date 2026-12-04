import type { BillingInterval, BillingStatus, Plan, PlanCatalog } from "@logbeam/billing";
import { formatCount } from "./format";

export type Tone = "info" | "warning" | "critical";

export interface Notice {
  tone: Tone;
  title: string;
  body: string;
}

const DAY_MS = 86_400_000;
const dateFmt = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

export const formatDate = (d: Date) => dateFmt.format(d);

/** "$9", "$1,490". Prices are whole dollars on every launch plan; cents show only when present. */
export function formatPrice(cents: number): string {
  const dollars = cents / 100;
  return `$${dollars.toLocaleString("en", { minimumFractionDigits: Number.isInteger(dollars) ? 0 : 2, maximumFractionDigits: 2 })}`;
}

/** Days left, rounded up so "ends later today" reads as 1 day. */
export function daysLeft(until: Date, now: Date): number {
  return Math.max(0, Math.ceil((until.getTime() - now.getTime()) / DAY_MS));
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/**
 * The one notice the dashboard shows about billing, most urgent first, or null when all is well.
 * Mirrors the soft limit: 80% heads-up, 100% over plan but still collecting, 120% paused.
 */
export function billingNotice(status: BillingStatus, now: Date): Notice | null {
  const { entitlement, usage, subscription, period } = status;
  const resets = formatDate(period.end);

  if (entitlement.source === "none") {
    const trialOver = subscription?.status === "trialing";
    const onHold = subscription?.status === "on_hold";
    return {
      tone: "critical",
      title: trialOver ? "Your free trial has ended" : onHold ? "Your payment did not go through" : "No active plan",
      body: onHold
        ? "Event collection is paused until the payment method is updated."
        : "Event collection is paused. Choose a plan to start collecting again.",
    };
  }
  if (usage.level === "blocked") {
    return {
      tone: "critical",
      title: "Event collection is paused",
      body: `This workspace used ${formatCount(usage.used)} events this month, past its ${formatCount(usage.limit)} plan and the 20% grace. Upgrade to resume now, or collection restarts on ${resets}.`,
    };
  }
  if (subscription?.status === "past_due") {
    return { tone: "warning", title: "Your last payment failed", body: "We're retrying the charge. Update your payment method to avoid a pause." };
  }
  if (usage.level === "over") {
    return {
      tone: "warning",
      title: "You're over your plan",
      body: `${formatCount(usage.used)} of ${formatCount(usage.limit)} events used. We keep collecting up to ${formatCount(usage.hardCap)}, then pause until ${resets}. Upgrade to stay covered.`,
    };
  }
  if (usage.level === "warning") {
    const pct = Math.floor((usage.used / usage.limit) * 100);
    return { tone: "info", title: `${pct}% of this month's events used`, body: `${formatCount(usage.used)} of ${formatCount(usage.limit)} events. Usage resets on ${resets}.` };
  }
  if (entitlement.source === "trial" && subscription?.trialEndsAt) {
    const left = daysLeft(subscription.trialEndsAt, now);
    if (left <= 3) {
      return { tone: "info", title: `Your trial ends in ${plural(left, "day")}`, body: "Choose a plan to keep collecting events after the trial." };
    }
  }
  if (subscription?.status === "cancelled" && subscription.currentPeriodEnd) {
    return { tone: "info", title: "Your plan won't renew", body: `It stays active until ${formatDate(subscription.currentPeriodEnd)}.` };
  }
  return null;
}

export interface PlanCard {
  plan: Plan;
  price: string;
  /** "/mo" or "/yr". */
  per: string;
  /** Monthly equivalent shown under yearly prices. */
  note: string | null;
  current: boolean;
}

export function planCards(catalog: PlanCatalog, interval: BillingInterval, status: BillingStatus): PlanCard[] {
  const paid = status.entitlement.source === "paid" ? status.subscription : null;
  return catalog.plans.map((plan) => ({
    plan,
    price: formatPrice(plan.priceCents[interval]),
    per: interval === "month" ? "/mo" : "/yr",
    note: interval === "year" ? `${formatPrice(Math.round(plan.priceCents.year / 12))}/mo billed yearly` : null,
    current: !!paid && paid.planId === plan.id && paid.interval === interval,
  }));
}

/** Width of the usage meter, capped at the hard cap so the bar never overflows. */
export function usagePercent(used: number, limit: number): number {
  if (limit <= 0) return 100;
  return Math.min(120, Math.round((used / limit) * 100));
}

export const parseInterval = (v: string | undefined): BillingInterval => (v === "year" ? "year" : "month");
