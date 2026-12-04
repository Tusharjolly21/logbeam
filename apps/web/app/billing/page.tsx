import Link from "next/link";
import type { BillingStatus } from "@logbeam/billing";
import { getCurrentWorkspace, requireUser } from "@/lib/auth";
import { billing, workspaceBilling } from "@/lib/billing";
import { canManageBilling, checkoutErrorMessage } from "@/lib/billing-actions-core";
import { billingNotice, daysLeft, formatDate, parseInterval, planCards, usagePercent } from "@/lib/billing-view";
import { formatCount } from "@/lib/format";
import { checkout } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Billing · LogBeam" };

type Search = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

function planSummary(s: BillingStatus, now: Date): string {
  const sub = s.subscription;
  const name = s.entitlement.plan ? `${s.entitlement.plan.name} events/month` : "No plan";
  switch (s.entitlement.source) {
    case "trial":
      return `Free trial (${name}), ${daysLeft(sub!.trialEndsAt!, now)} days left`;
    case "paid":
      if (sub?.status === "cancelled" && sub.currentPeriodEnd) return `${name}, active until ${formatDate(sub.currentPeriodEnd)}`;
      return `${name}, billed ${sub?.interval === "year" ? "yearly" : "monthly"}${sub?.currentPeriodEnd ? `, renews ${formatDate(sub.currentPeriodEnd)}` : ""}`;
    case "free":
      return `Free plan (${name})`;
    case "none":
      return "No active plan";
  }
}

export default async function BillingPage({ searchParams }: { searchParams: Search }) {
  const [, workspace] = await Promise.all([requireUser(), getCurrentWorkspace()]);
  const sp = await searchParams;
  const interval = parseInterval(one(sp.interval));
  const error = checkoutErrorMessage(one(sp.error));
  const now = new Date();
  const status = await workspaceBilling(workspace.id);

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6">
      <header className="mb-6 flex items-baseline gap-3">
        <Link href="/dashboard" className="text-lg font-semibold tracking-tight">LogBeam</Link>
        <span className="text-muted">/</span>
        <h1 className="font-medium">Billing</h1>
      </header>

      {!status ? (
        <p className="rounded-xl border border-line bg-surface-1 p-8 text-center text-sm text-muted">
          This is a self-hosted LogBeam. There are no plans or event limits.
        </p>
      ) : (
        <div className="space-y-6">
          {one(sp.checkout) === "done" && (
            <p role="status" className="rounded-xl border border-good/40 bg-good/10 px-4 py-3 text-sm">
              Thanks! Your payment is being confirmed. Your plan updates here within a minute.
            </p>
          )}
          {error && (
            <p role="alert" className="rounded-xl border border-critical/40 bg-critical/10 px-4 py-3 text-sm">{error}</p>
          )}
          <CurrentPlan status={status} now={now} />
          <Plans status={status} interval={interval} canBuy={canManageBilling(workspace.role)} />
        </div>
      )}
    </div>
  );
}

function CurrentPlan({ status, now }: { status: BillingStatus; now: Date }) {
  const { usage } = status;
  const pct = usagePercent(usage.used, usage.limit);
  const notice = billingNotice(status, now);
  const barColor = usage.level === "blocked" ? "var(--critical)" : usage.level === "over" ? "var(--warning)" : "var(--accent)";
  return (
    <section className="rounded-xl border border-line bg-surface-1 p-5">
      <h2 className="text-sm font-semibold">Current plan</h2>
      <p className="mt-1 text-sm text-muted">{planSummary(status, now)}</p>
      <div className="mt-5 flex items-baseline justify-between text-sm">
        <span className="font-medium">Events this month</span>
        <span className="tabular text-muted">
          {formatCount(usage.used)} / {formatCount(usage.limit)}
        </span>
      </div>
      <div
        className="relative mt-2 h-2 overflow-hidden rounded-full bg-surface-0"
        role="meter"
        aria-label="Events used this month"
        aria-valuemin={0}
        aria-valuemax={usage.hardCap}
        aria-valuenow={usage.used}
      >
        {/* The track spans 0 to 120% (the hard cap); the tick marks 100% of the plan. */}
        <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${(pct / 120) * 100}%`, background: barColor }} />
        <div className="absolute inset-y-0 w-px bg-ink/40" style={{ left: `${(100 / 120) * 100}%` }} />
      </div>
      <p className="mt-2 text-xs text-muted">
        Resets {formatDate(status.period.end)}. Collection continues to {formatCount(usage.hardCap)} (120% of the plan), then pauses.
      </p>
      {notice && <p className="mt-4 text-sm">{notice.title}. {notice.body}</p>}
    </section>
  );
}

function Plans({ status, interval, canBuy }: { status: BillingStatus; interval: "month" | "year"; canBuy: boolean }) {
  const cards = planCards(billing().catalog, interval, status);
  const payingNow = status.entitlement.source === "paid" && status.subscription?.status !== "cancelled";
  const tab = (value: "month" | "year", label: string) => (
    <Link
      href={`/billing?interval=${value}`}
      aria-current={interval === value ? "page" : undefined}
      className={`rounded-md px-3 py-1 ${interval === value ? "bg-surface-1 font-medium shadow-sm" : "text-muted hover:text-ink"}`}
    >
      {label}
    </Link>
  );
  return (
    <section>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-sm font-semibold">Plans</h2>
        <nav className="flex gap-1 rounded-lg bg-surface-0 p-1 text-sm ring-1 ring-line">
          {tab("month", "Monthly")}
          {tab("year", "Yearly · 2 months free")}
        </nav>
      </div>
      <p className="mb-4 text-sm text-muted">Every feature on every plan. Plans differ only in events, sites, seats and data retention.</p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((c) => (
          <div key={c.plan.id} className={`flex flex-col rounded-xl border bg-surface-1 p-5 ${c.current ? "border-accent" : "border-line"}`}>
            <h3 className="font-semibold">{c.plan.name} events / month</h3>
            <p className="mt-2">
              <span className="tabular text-2xl font-semibold">{c.price}</span>
              <span className="text-sm text-muted">{c.per}</span>
            </p>
            {c.note && <p className="text-xs text-muted">{c.note}</p>}
            <ul className="mt-3 flex-1 space-y-1 text-sm text-muted">
              <li>{c.plan.sites} sites</li>
              <li>{c.plan.seats === 1 ? "1 seat" : `${c.plan.seats} seats`}</li>
              <li>{c.plan.retentionMonths / 12} {c.plan.retentionMonths === 12 ? "year" : "years"} data retention</li>
            </ul>
            {c.current ? (
              <p className="mt-4 text-center text-sm font-medium text-accent">Current plan</p>
            ) : (
              <form action={checkout} className="mt-4">
                <input type="hidden" name="planId" value={c.plan.id} />
                <input type="hidden" name="interval" value={interval} />
                <button
                  type="submit"
                  disabled={!canBuy || payingNow}
                  title={!canBuy ? "Only owners and admins can change the plan" : payingNow ? "Plan changes are coming soon" : undefined}
                  className="w-full rounded-lg bg-accent px-3 py-2 text-sm font-medium text-white hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Choose {c.plan.name}
                </button>
              </form>
            )}
          </div>
        ))}
      </div>
      <p className="mt-4 text-sm text-muted">Need more than 20M events a month? Email support@logbeam.io.</p>
    </section>
  );
}
