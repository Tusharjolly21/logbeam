import Link from "next/link";
import { WorkspaceShell } from "@/components/app-header";
import { PageHeader } from "@/components/shell/page-header";
import { Notice } from "@/components/card";
import { BoltIcon, CardIcon, CheckIcon, LayersIcon } from "@/components/icons";
import { SectionTitle } from "@/components/section-title";
import { Segmented } from "@/components/segmented";
import { isComplimentary, type BillingStatus } from "@logbeam/billing";
import { getCurrentWorkspace, requireUser } from "@/lib/auth";
import { billing, workspaceBilling } from "@/lib/billing";
import { canManageBilling, changeOutcomeMessage, checkoutErrorMessage } from "@/lib/billing-actions-core";
import { billingNotice, canChangeInPlace, daysLeft, formatDate, formatPrice, inCardTrialView, parseInterval, planCards, upcomingChange, usagePercent } from "@/lib/billing-view";
import { formatCount } from "@/lib/format";
import { cancelPlan, changePlan, checkout, keepCurrentPlan, openPortal, resumePlan } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Billing · LogBeam" };

type Search = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

function planSummary(s: BillingStatus, now: Date): string {
  const sub = s.subscription;
  const name = s.entitlement.plan ? `${s.entitlement.plan.name} events/month` : "No plan";
  switch (s.entitlement.source) {
    case "trial": {
      const left = `${daysLeft(sub!.trialEndsAt!, now)} days left`;
      if (!sub?.provider || !s.entitlement.plan) return `Free trial (${name}), ${left}`;
      const ends = formatDate(sub.trialEndsAt!);
      if (sub.cancelAtPeriodEnd) return `Free trial (${name}), ends ${ends}. Cancelled, so your card won't be charged.`;
      const price = `${formatPrice(s.entitlement.plan.priceCents[sub.interval])}${sub.interval === "year" ? "/yr" : "/mo"}`;
      return `Free trial (${name}), ${left}. Then ${price}, first charged ${ends}.`;
    }
    case "paid":
      if (isComplimentary(sub)) return `${name}, free from LogBeam. Nothing to pay, and it doesn't expire.`;
      if ((sub?.status === "cancelled" || sub?.cancelAtPeriodEnd) && sub.currentPeriodEnd) return `${name}, active until ${formatDate(sub.currentPeriodEnd)}`;
      return `${name}, billed ${sub?.interval === "year" ? "yearly" : "monthly"}${sub?.currentPeriodEnd ? `, renews ${formatDate(sub.currentPeriodEnd)}` : ""}`;
    case "free":
      return `Free plan (${name})`;
    case "none":
      return "No active plan";
  }
}

export default async function BillingPage({ searchParams }: { searchParams: Search }) {
  const [user, workspace] = await Promise.all([requireUser(), getCurrentWorkspace()]);
  const sp = await searchParams;
  const interval = parseInterval(one(sp.interval));
  const error = checkoutErrorMessage(one(sp.error));
  const changed = changeOutcomeMessage(one(sp.changed));
  const now = new Date();
  const status = await workspaceBilling(workspace.id);

  return (
    <>
      <WorkspaceShell email={user.email} width="max-w-5xl">
        <PageHeader title="Billing" />
        {!status ? (
          <p className="card p-8 text-center text-sm text-muted">This is a self-hosted LogBeam. There are no plans or event limits.</p>
        ) : (
          <div className="space-y-8">
            {one(sp.checkout) === "done" && (
              <Notice tone="good" title="Thanks!">
                Your checkout is being confirmed. Your plan updates here within a minute.
              </Notice>
            )}
            {changed && (
              <Notice tone="good" title={`${changed.title}.`}>
                {changed.body}
              </Notice>
            )}
            {error && (
              <Notice tone="critical" role="alert">
                {error}
              </Notice>
            )}
            <CurrentPlan status={status} now={now} canManage={canManageBilling(workspace.role)} />
            <Plans status={status} interval={interval} canBuy={canManageBilling(workspace.role)} />
          </div>
        )}
      </WorkspaceShell>
    </>
  );
}

function CurrentPlan({ status, now, canManage }: { status: BillingStatus; now: Date; canManage: boolean }) {
  const { usage } = status;
  const upcoming = upcomingChange(status, billing().catalog);
  const pct = usagePercent(usage.used, usage.limit);
  const notice = billingNotice(status, now);
  const barColor = usage.level === "blocked" ? "var(--critical)" : usage.level === "over" ? "var(--warning)" : "var(--accent)";
  return (
    <section className="card p-5 sm:p-6">
      <SectionTitle icon={<CardIcon />}>Current plan</SectionTitle>
      <p className="mt-1 text-sm text-muted">{planSummary(status, now)}</p>
      {upcoming && <p className="mt-1 text-sm">{upcoming}</p>}
      {usage.limit === 0 ? (
        // No plan yet: a meter against 0 would read "190 / 0, continues to 0". Just the count.
        <div className="mt-6 flex items-baseline justify-between gap-3">
          <span className="text-sm font-medium">Events this month</span>
          <span className="tabular font-display text-2xl font-semibold tracking-tight text-ink">{formatCount(usage.used)}</span>
        </div>
      ) : (
        <>
          <div className="mt-6 flex items-baseline justify-between gap-3">
            <span className="text-sm font-medium">Events this month</span>
            <span className="tabular text-sm text-muted">
              <span className="font-display text-2xl font-semibold tracking-tight text-ink">{formatCount(usage.used)}</span> / {formatCount(usage.limit)}
            </span>
          </div>
          <div
            className="relative mt-3 h-2.5 overflow-hidden rounded-full bg-surface-0 ring-1 ring-inset ring-line"
            role="meter"
            aria-label="Events used this month"
            aria-valuemin={0}
            aria-valuemax={usage.hardCap}
            aria-valuenow={usage.used}
          >
            {/* The track spans 0 to 120% (the hard cap); the tick marks 100% of the plan. */}
            <div className="anim-bar absolute inset-y-0 left-0 rounded-full" style={{ width: `${(pct / 120) * 100}%`, background: usage.level === "ok" ? "var(--beam)" : barColor }} />
            <div className="absolute inset-y-0 w-px bg-ink/40" style={{ left: `${(100 / 120) * 100}%` }} />
          </div>
          <p className="mt-3 text-xs leading-relaxed text-muted">
            Resets {formatDate(status.period.end)}. Collection continues to {formatCount(usage.hardCap)} (120% of the plan), then pauses.
          </p>
        </>
      )}
      {notice && (
        <p className="mt-4 text-sm">
          <span className="font-medium">{notice.title}.</span> <span className="text-muted">{notice.body}</span>
        </p>
      )}
      {canManage && <ManagePlan status={status} />}
    </section>
  );
}

/** Card and invoices, a waiting downgrade, and cancel or resume. Only for people who may spend the workspace's money. */
function ManagePlan({ status }: { status: BillingStatus }) {
  const sub = status.subscription;
  if (!sub?.providerCustomerId && !canChangeInPlace(status)) return null;
  const running = sub?.status === "active";
  const trial = inCardTrialView(status);
  const until = sub?.currentPeriodEnd ? formatDate(sub.currentPeriodEnd) : "the end of the paid period";
  return (
    <div className="mt-6 flex flex-wrap items-start gap-2 border-t border-line pt-5">
      {sub?.providerCustomerId && (
        <form action={openPortal}>
          <button type="submit" className="btn btn-sm">Payment method and invoices</button>
        </form>
      )}
      {running && sub.scheduledChange && !sub.cancelAtPeriodEnd && (
        <form action={keepCurrentPlan}>
          <button type="submit" className="btn btn-sm">Keep current plan</button>
        </form>
      )}
      {running && sub.cancelAtPeriodEnd && (
        <form action={resumePlan}>
          <button type="submit" className="btn btn-sm btn-primary">Resume plan</button>
        </form>
      )}
      {running && !sub.cancelAtPeriodEnd && (
        // A disclosure rather than a dialog: the second click is the confirmation, and it works without JavaScript.
        <details className="ml-auto flex flex-col items-end">
          <summary className="btn btn-sm cursor-pointer list-none text-muted">{trial ? "Cancel trial" : "Cancel plan"}</summary>
          <form action={cancelPlan} className="mt-3 max-w-sm rounded-xl border border-line p-3 text-sm">
            <p className="text-muted">
              {trial
                ? `Your trial stays active until ${sub.trialEndsAt ? formatDate(sub.trialEndsAt) : until} and then ends. Your card won't be charged. You can resume it any time before then.`
                : `Your plan stays active until ${until} and then won't renew. You can resume it any time before then.`}
            </p>
            <button type="submit" className="btn btn-sm btn-danger mt-3">{trial ? "Cancel trial" : "Cancel at period end"}</button>
          </form>
        </details>
      )}
    </div>
  );
}

function Plans({ status, interval, canBuy }: { status: BillingStatus; interval: "month" | "year"; canBuy: boolean }) {
  const cards = planCards(billing().catalog, interval, status, new Date());
  return (
    <section>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
        <SectionTitle icon={<LayersIcon />}>Plans</SectionTitle>
        <Segmented
          label="Billing interval"
          items={[
            { key: "month", label: "Monthly", href: "/billing?interval=month" },
            { key: "year", label: "Yearly · 2 months free", href: "/billing?interval=year" },
          ]}
          value={interval}
        />
      </div>
      <p className="mb-5 text-sm text-muted">
        Every feature on every plan. Plans differ only in events, sites, seats and data retention.
        {status.trialOfferDays > 0 &&
          ` Start with a ${status.trialOfferDays}-day free trial on any plan: add a card at checkout, pay nothing until the trial ends, and cancel here any time before.`}
      </p>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((c) => (
          <div key={c.plan.id} className={`card relative flex flex-col p-5 ${c.current ? "!border-transparent ring-2 ring-accent" : ""}`}>
            {c.current && <span className="chip absolute right-4 top-4 !border-accent/25 !bg-accent/10 !text-accent">Current plan</span>}
            <h3 className="inline-flex items-center gap-1.5 text-sm font-medium text-muted">
              <BoltIcon width={14} height={14} className={c.current ? "text-accent" : ""} />
              {c.plan.name} events / month
            </h3>
            <p className="mt-3">
              <span className="tabular text-[1.75rem] font-medium leading-none tracking-[-0.02em]">{c.price}</span>
              <span className="ml-1 text-sm text-muted">{c.per}</span>
            </p>
            {c.note && <p className="mt-1 text-xs text-muted">{c.note}</p>}
            <ul className="mt-5 flex-1 space-y-2 text-sm">
              {[`${c.plan.sites} sites`, c.plan.seats === 1 ? "1 seat" : `${c.plan.seats} seats`, `${c.plan.retentionMonths / 12} ${c.plan.retentionMonths === 12 ? "year" : "years"} data retention`].map((line) => (
                <li key={line} className="flex items-center gap-2.5">
                  <CheckIcon className="shrink-0 text-accent" width={14} height={14} />
                  {line}
                </li>
              ))}
            </ul>
            {c.action && (
              <form action={c.action === "checkout" ? checkout : changePlan} className="mt-6">
                <input type="hidden" name="planId" value={c.plan.id} />
                <input type="hidden" name="interval" value={interval} />
                <button
                  type="submit"
                  disabled={!canBuy || c.scheduled}
                  title={!canBuy ? "Only owners and admins can change the plan" : undefined}
                  className={`btn w-full ${c.action === "downgrade" || c.action === "switch" ? "" : "btn-primary"}`}
                >
                  {c.cta}
                </button>
                {c.hint && <p className="mt-2 text-center text-xs text-muted">{c.hint}</p>}
              </form>
            )}
          </div>
        ))}
      </div>
      <p className="mt-5 text-sm text-muted">Need more than 20M events a month? Email support@logbeam.io.</p>
    </section>
  );
}
