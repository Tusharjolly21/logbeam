import { findPlan, type PlanCatalog } from "@logbeam/billing";
import { planState, type PlanKind, type PlanState } from "./accounts";
import type { SubscriptionRecord } from "./types";

const DAY = 86_400_000;

/**
 * Monthly revenue in US cents at the catalog's list prices: a monthly plan's price, a yearly plan's price over 12.
 * Buyers paying in another currency pay their local price, so this is an estimate; it never counts a trial, a plan
 * LogBeam gives for free, or a plan on hold.
 */
export function monthlyCents(sub: Pick<SubscriptionRecord, "plan">, catalog: PlanCatalog): number {
  const plan = findPlan(catalog, sub.plan.planId);
  if (!plan) return 0;
  return sub.plan.interval === "year" ? Math.round(plan.priceCents.year / 12) : plan.priceCents.month;
}

/** Plans that bring money in this month: paying, paid until a date, or a renewal the provider is still retrying. */
const EARNING: readonly PlanKind[] = ["paying", "cancelling", "failing"];

export interface RevenueRow {
  workspaceId: string;
  workspaceName: string;
  ownerId: string | null;
  email: string | null;
  name: string | null;
  plan: PlanState;
  /** This plan's share of monthly revenue (0 when it brings none now), US cents. */
  monthlyCents: number;
  /** What it would bring if it paid: for trials, the revenue waiting at the first charge. */
  listMonthlyCents: number;
  lastEventAt: string;
  /** The next date that matters as a time, for sorting "ends soonest" lists. */
  dueAt: string | null;
  onHold: boolean;
}

export function toRevenueRow(sub: SubscriptionRecord, catalog: PlanCatalog, now: Date): RevenueRow {
  const plan = planState(sub.plan, catalog, now);
  const list = monthlyCents(sub, catalog);
  const onHold = sub.plan.status === "on_hold";
  const due = plan.kind === "trial" ? sub.plan.trialEndsAt : plan.kind === "cancelling" || plan.kind === "paying" ? sub.plan.currentPeriodEnd : null;
  return {
    workspaceId: sub.workspaceId,
    workspaceName: sub.workspaceName,
    ownerId: sub.owner?.id ?? null,
    email: sub.owner?.email ?? null,
    name: sub.owner?.name?.trim() || null,
    plan,
    monthlyCents: EARNING.includes(plan.kind) && !onHold ? list : 0,
    listMonthlyCents: plan.kind === "free" ? 0 : list,
    lastEventAt: sub.lastEventAt.toISOString(),
    dueAt: due?.toISOString() ?? null,
    onHold,
  };
}

export interface RevenueSummary {
  /** Monthly revenue and a year of it, at list prices (US cents). */
  mrrCents: number;
  arrCents: number;
  paying: number;
  /** Average monthly revenue per paying workspace. */
  averageCents: number;
  trials: number;
  /** Monthly revenue the trials bring if every one turns into a paid plan. */
  trialMrrCents: number;
  trialsEndingThisWeek: number;
  /** Paying but will not renew, and payments failing: revenue at risk. */
  atRiskCents: number;
  cancelling: number;
  failing: number;
  free: number;
  /** Trials whose free days are over: how many went on to pay. Null before any trial ended. */
  trialToPaid: { converted: number; ended: number; rate: number } | null;
}

export function revenueSummary(rows: readonly RevenueRow[], subs: readonly SubscriptionRecord[], now: Date): RevenueSummary {
  const of = (k: PlanKind) => rows.filter((r) => r.plan.kind === k);
  const mrr = rows.reduce((n, r) => n + r.monthlyCents, 0);
  const paying = rows.filter((r) => r.monthlyCents > 0).length;
  const trials = of("trial");
  const weekAhead = now.getTime() + 7 * DAY;
  const atRisk = rows.filter((r) => r.plan.kind === "cancelling" || r.plan.kind === "failing").reduce((n, r) => n + r.listMonthlyCents, 0);

  // A provider trial is over once trialEndsAt has passed. It converted if the plan still brings money in.
  let converted = 0;
  let ended = 0;
  subs.forEach((s, i) => {
    if (!s.plan.provider || s.plan.provider === "logbeam" || !s.plan.trialEndsAt || s.plan.trialEndsAt.getTime() > now.getTime()) return;
    ended += 1;
    if (rows[i]!.monthlyCents > 0) converted += 1;
  });

  return {
    mrrCents: mrr,
    arrCents: mrr * 12,
    paying,
    averageCents: paying ? Math.round(mrr / paying) : 0,
    trials: trials.length,
    trialMrrCents: trials.reduce((n, r) => n + r.listMonthlyCents, 0),
    trialsEndingThisWeek: trials.filter((r) => r.dueAt && Date.parse(r.dueAt) <= weekAhead).length,
    atRiskCents: atRisk,
    cancelling: of("cancelling").length,
    failing: of("failing").length,
    free: of("free").length,
    trialToPaid: ended ? { converted, ended, rate: converted / ended } : null,
  };
}

export interface PlanMixRow {
  planId: string;
  name: string;
  paying: number;
  trials: number;
  mrrCents: number;
}

/** Paying and trialing workspaces per plan, biggest revenue first, then most trials. */
export function planMix(rows: readonly RevenueRow[], subs: readonly SubscriptionRecord[], catalog: PlanCatalog): PlanMixRow[] {
  const by = new Map<string, PlanMixRow>();
  subs.forEach((s, i) => {
    const r = rows[i]!;
    if (r.monthlyCents === 0 && r.plan.kind !== "trial") return;
    const id = s.plan.planId;
    const row = by.get(id) ?? { planId: id, name: findPlan(catalog, id)?.name ?? id, paying: 0, trials: 0, mrrCents: 0 };
    if (r.plan.kind === "trial") row.trials += 1;
    else row.paying += 1;
    row.mrrCents += r.monthlyCents;
    by.set(id, row);
  });
  const order = new Map(catalog.plans.map((p, i) => [p.id, i]));
  return [...by.values()].sort((a, b) => b.mrrCents - a.mrrCents || b.trials - a.trials || (order.get(a.planId) ?? 99) - (order.get(b.planId) ?? 99));
}

/** Trials, soonest first charge first: who to say hello to before the card is charged. */
export function trialsBySoonest(rows: readonly RevenueRow[]): RevenueRow[] {
  return rows.filter((r) => r.plan.kind === "trial").sort((a, b) => (a.dueAt ?? "").localeCompare(b.dueAt ?? ""));
}

/** Failing payments first, then plans that will not renew, soonest end first. */
export function atRisk(rows: readonly RevenueRow[]): RevenueRow[] {
  const rank = (r: RevenueRow) => (r.plan.kind === "failing" ? 0 : 1);
  return rows.filter((r) => r.plan.kind === "failing" || r.plan.kind === "cancelling").sort((a, b) => rank(a) - rank(b) || (a.dueAt ?? "").localeCompare(b.dueAt ?? ""));
}

/** US cents as "$1,240" or "$9.50", for the revenue figures. */
export function usd(cents: number): string {
  const whole = cents % 100 === 0 || Math.abs(cents) >= 100_000;
  return new Intl.NumberFormat("en", { style: "currency", currency: "USD", minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2 }).format(cents / 100);
}
