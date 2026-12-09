import { classifyPlanChange, findPlan, isComplimentary, type BillingInterval, type BillingStatus, type Plan, type PlanCatalog } from "@logbeam/billing";
import { formatCount } from "./format";

export type Tone = "info" | "warning" | "critical";

export interface Notice {
  tone: Tone;
  title: string;
  body: string;
  /** Button text when the notice asks for something other than viewing or upgrading plans. */
  action?: string;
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
  const { entitlement, usage, subscription, period, trialOfferDays } = status;
  const resets = formatDate(period.end);

  if (entitlement.source === "none") {
    const trialOver = subscription?.status === "trialing";
    const onHold = subscription?.status === "on_hold";
    if (!subscription && trialOfferDays > 0) {
      return {
        tone: "info",
        title: `Start your ${trialOfferDays}-day free trial`,
        body: "Pick a plan and add a card to start collecting events. Nothing is charged until the trial ends, and you can cancel any time before.",
        action: "Start free trial",
      };
    }
    return {
      tone: "critical",
      title: trialOver ? "Your free trial has ended" : onHold ? "Your payment did not go through" : "No active plan",
      body: onHold
        ? "Event collection is paused until the payment method is updated."
        : trialOfferDays > 0
          ? `Event collection is paused. Pick a plan and add a card to start a ${trialOfferDays}-day free trial.`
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
    const ends = formatDate(subscription.trialEndsAt);
    // A card trial: the card on file is charged when it ends, unless the customer cancelled.
    if (subscription.provider) {
      if (subscription.cancelAtPeriodEnd) {
        return { tone: "info", title: "Your trial ends without a charge", body: `It stays active until ${ends}. Your card won't be charged.` };
      }
      const left = daysLeft(subscription.trialEndsAt, now);
      if (left <= 3 && entitlement.plan) {
        const price = `${formatPrice(entitlement.plan.priceCents[subscription.interval])}${subscription.interval === "year" ? "/yr" : "/mo"}`;
        return { tone: "info", title: `Your trial ends in ${plural(left, "day")}`, body: `Your card is charged ${price} on ${ends}. Cancel before then to pay nothing.` };
      }
      return null;
    }
    const left = daysLeft(subscription.trialEndsAt, now);
    if (left <= 3) {
      return { tone: "info", title: `Your trial ends in ${plural(left, "day")}`, body: "Choose a plan to keep collecting events after the trial." };
    }
  }
  if ((subscription?.status === "cancelled" || subscription?.cancelAtPeriodEnd) && subscription.currentPeriodEnd) {
    return { tone: "info", title: "Your plan won't renew", body: `It stays active until ${formatDate(subscription.currentPeriodEnd)}.` };
  }
  return null;
}

/**
 * Whether the workspace pays through a running subscription that can be changed in place (as opposed to
 * buying one through checkout). A cancelled plan still in its paid period must be bought again. A complimentary
 * plan has nothing to change or cancel: buying a plan replaces it.
 */
export function canChangeInPlace(status: BillingStatus): boolean {
  const sub = status.subscription;
  return !!sub?.provider && !isComplimentary(sub) && (sub.status === "active" || sub.status === "past_due" || sub.status === "on_hold");
}

/** One line under "Current plan" about a downgrade waiting for the renewal. A pending cancellation is billingNotice's. */
export function upcomingChange(status: BillingStatus, catalog: PlanCatalog): string | null {
  const sub = status.subscription;
  if (!sub || sub.cancelAtPeriodEnd) return null;
  if (sub.scheduledChange) {
    const plan = findPlan(catalog, sub.scheduledChange.planId);
    const name = plan ? `${plan.name} events/month` : "another plan";
    const billed = sub.scheduledChange.interval === "year" ? "yearly" : "monthly";
    return `Changes to ${name}, billed ${billed}, on ${formatDate(sub.scheduledChange.effectiveAt)}.`;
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
  /** The downgrade already waiting for the renewal, if this is its plan. */
  scheduled: boolean;
  /**
   * What the button does: buy through checkout (with the free trial when the workspace still has it), change the
   * running subscription now (upgrade), at the renewal (downgrade), or now without a charge during a card trial
   * (switch). Null on the current plan.
   */
  action: "checkout" | "upgrade" | "downgrade" | "switch" | null;
  /** Button text. */
  cta: string;
  /** One line under the button: what it costs and when. */
  hint: string | null;
}

/** Whether the workspace is in a card trial: a provider subscription whose card is charged when the trial ends. */
export const inCardTrialView = (status: BillingStatus) => status.entitlement.source === "trial" && !!status.subscription?.provider;

export function planCards(catalog: PlanCatalog, interval: BillingInterval, status: BillingStatus, now: Date = new Date()): PlanCard[] {
  const sub = status.subscription;
  const cardTrial = inCardTrialView(status);
  const holder = status.entitlement.source === "paid" || cardTrial ? sub : null;
  const inPlace = canChangeInPlace(status) && sub ? sub : null;
  const trialDays = status.trialOfferDays;
  const firstCharge = formatDate(new Date(now.getTime() + trialDays * DAY_MS));
  return catalog.plans.map((plan) => {
    const current = !!holder && holder.planId === plan.id && holder.interval === interval;
    const scheduled = !!sub?.scheduledChange && sub.scheduledChange.planId === plan.id && sub.scheduledChange.interval === interval;
    const kind = inPlace ? classifyPlanChange(catalog, inPlace, { planId: plan.id, interval }) : null;
    const action: PlanCard["action"] = current ? null : !inPlace ? "checkout" : cardTrial ? "switch" : kind === "downgrade" ? "downgrade" : "upgrade";
    const price = formatPrice(plan.priceCents[interval]);
    const per = interval === "month" ? "/mo" : "/yr";
    const cta =
      action === "checkout" ? (trialDays > 0 ? `Start ${trialDays}-day free trial` : `Choose ${plan.name}`)
      : action === "upgrade" ? `Upgrade to ${plan.name}`
      : action === "switch" ? `Switch to ${plan.name}`
      : action === "downgrade" ? (scheduled ? `Starts ${formatDate(sub!.scheduledChange!.effectiveAt)}` : `Switch to ${plan.name} at renewal`)
      : "Current plan";
    const hint =
      action === "checkout" && trialDays > 0 ? `Card needed. $0 today, then ${price}${per} from ${firstCharge}.`
      : action === "switch" ? `Starts now. Your trial still ends ${sub?.trialEndsAt ? formatDate(sub.trialEndsAt) : "on the same day"}, then ${price}${per}.`
      : action === "upgrade" ? "Starts now. You pay the prorated difference."
      : action === "downgrade" && !scheduled ? "Starts at renewal. Nothing to pay now."
      : null;
    return {
      plan,
      price,
      per,
      note: interval === "year" ? `${formatPrice(Math.round(plan.priceCents.year / 12))}/mo billed yearly` : null,
      current,
      scheduled,
      action,
      cta,
      hint,
    };
  });
}

/** Width of the usage meter, capped at the hard cap so the bar never overflows. */
export function usagePercent(used: number, limit: number): number {
  if (limit <= 0) return 100;
  return Math.min(120, Math.round((used / limit) * 100));
}

export const parseInterval = (v: string | undefined): BillingInterval => (v === "year" ? "year" : "month");
