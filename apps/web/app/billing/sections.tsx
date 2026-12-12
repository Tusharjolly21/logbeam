import { Notice } from "@/components/card";
import { BoltIcon, CalendarIcon, CardIcon, CheckIcon, ClockIcon, LayersIcon } from "@/components/icons";
import { SectionTitle } from "@/components/section-title";
import { Segmented } from "@/components/segmented";
import type { BillingStatus, Plan } from "@logbeam/billing";
import { billing } from "@/lib/billing";
import { billingPageNotice, canChangeInPlace, formatDate, inCardTrialView, planCards, planHeadline, trialTerms, upcomingChange, usagePercent } from "@/lib/billing-view";
import { formatCount } from "@/lib/format";
import type { PricingCurrency } from "@/lib/marketing/price-currency";
import { PlanSubmitButton } from "@/components/analytics/checkout-button";
import { CurrencySwitch } from "./currency-switch";
import { cancelPlan, changePlan, checkout, keepCurrentPlan, openPortal, resumePlan } from "./actions";

// The Billing page's two sections. Server components: plan changes go through the server actions in ./actions.

export function CurrentPlan({ status, now, canManage }: { status: BillingStatus; now: Date; canManage: boolean }) {
  const { usage } = status;
  const { title, detail } = planHeadline(status, now);
  const upcoming = upcomingChange(status, billing().catalog);
  const notice = billingPageNotice(status, now);
  return (
    <section className="card p-5 sm:p-6" aria-labelledby="current-plan">
      <SectionTitle id="current-plan" icon={<CardIcon />}>
        Current plan
      </SectionTitle>
      <div className="mt-5 flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div className="min-w-0">
          <p className="font-display text-xl font-semibold tracking-tight text-ink">{title}</p>
          {detail && <p className="mt-1 text-sm text-muted">{detail}</p>}
          {upcoming && <p className="mt-1 text-sm">{upcoming}</p>}
        </div>
        {usage.limit === 0 && (
          // No plan: nothing to measure against, so just the count. A meter against 0 reads as an alarm.
          <div className="sm:text-right">
            <p className="tabular font-display text-2xl font-medium leading-none tracking-tight text-ink">{formatCount(usage.used)}</p>
            <p className="mt-1.5 text-xs text-muted">events this month</p>
          </div>
        )}
      </div>
      {usage.limit > 0 && <UsageMeter status={status} />}
      {notice && (
        <div className="mt-5">
          <Notice tone={notice.tone} title={`${notice.title}.`} role={notice.tone === "critical" ? "alert" : "status"}>
            {notice.body}
          </Notice>
        </div>
      )}
      {canManage && <ManagePlan status={status} />}
    </section>
  );
}

/** Events used against the plan. The track is the plan itself; going over turns it amber, a pause red. */
function UsageMeter({ status }: { status: BillingStatus }) {
  const { usage, period } = status;
  const pct = usagePercent(usage.used, usage.limit);
  const fill = usage.level === "blocked" ? "var(--critical)" : usage.level === "over" ? "var(--warning)" : "var(--beam)";
  return (
    <div className="mt-6 border-t border-line pt-5">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="font-medium">Events this month</span>
        <span className="tabular text-muted">
          <span className="font-medium text-ink">{formatCount(usage.used)}</span> of {formatCount(usage.limit)}
        </span>
      </div>
      <div
        className="relative mt-3 h-2 overflow-hidden rounded-full bg-surface-0 ring-1 ring-inset ring-line"
        role="meter"
        aria-label="Events used this month"
        aria-valuemin={0}
        aria-valuemax={usage.limit}
        aria-valuenow={Math.min(usage.used, usage.limit)}
        aria-valuetext={`${formatCount(usage.used)} of ${formatCount(usage.limit)} events`}
      >
        <div className="anim-bar absolute inset-y-0 left-0 rounded-full" style={{ width: `${pct}%`, background: fill }} />
      </div>
      <div className="mt-2.5 flex items-baseline justify-between gap-3 text-xs text-muted">
        <span>Resets {formatDate(period.end)}</span>
        <span className="tabular">{Math.floor((usage.used / usage.limit) * 100)}% used</span>
      </div>
    </div>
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

export function Plans({ status, now, interval, canBuy, currency }: { status: BillingStatus; now: Date; interval: "month" | "year"; canBuy: boolean; currency: PricingCurrency }) {
  const { plans } = billing().catalog;
  const cards = planCards(billing().catalog, interval, status, now, currency.currency);
  const trial = cards.some((c) => c.action === "checkout") ? trialTerms(status, now) : null;
  const largest = plans[plans.length - 1];
  return (
    <section aria-labelledby="plans">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
        <SectionTitle id="plans" icon={<LayersIcon />}>
          Plans
        </SectionTitle>
        <Segmented
          label="Billing interval"
          items={[
            { key: "month", label: "Monthly", href: "/billing?interval=month" },
            { key: "year", label: "Yearly · 2 months free", href: "/billing?interval=year" },
          ]}
          value={interval}
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <p className="text-sm text-muted">Every feature on every plan. Plans differ only in events, sites, seats and data retention.</p>
        {currency.choices.length > 1 && cards.some((c) => c.action === "checkout") && <CurrencySwitch value={currency.currency} choices={currency.choices} />}
      </div>
      {trial && (
        <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-2 rounded-2xl border border-line bg-surface-1 px-4 py-3 text-sm" aria-label="Free trial">
          <li className="inline-flex items-center gap-2">
            <ClockIcon width={15} height={15} className="shrink-0 text-muted" />
            <span>
              <span className="font-medium">{trial.days}-day free trial</span> <span className="text-muted">on every plan</span>
            </span>
          </li>
          <li className="inline-flex items-center gap-2 text-muted">
            <CardIcon width={15} height={15} className="shrink-0" />
            Card needed, $0 today
          </li>
          <li className="inline-flex items-center gap-2 text-muted">
            <CalendarIcon width={15} height={15} className="shrink-0" />
            First charge {trial.firstCharge}. Cancel any time before.
          </li>
        </ul>
      )}
      <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((c) => (
          <div
            key={c.plan.id}
            className={`card flex flex-col p-5 ${c.current ? "!border-transparent ring-2 ring-accent" : c.suggested ? "!border-transparent ring-1 ring-ink/25" : ""}`}
          >
            <h3 className="inline-flex items-center gap-1.5 text-sm font-medium text-muted">
              <BoltIcon width={14} height={14} className={c.current ? "text-accent" : ""} />
              {c.plan.name} events / month
            </h3>
            {/* The tag sits on the price row so every card's price lines up, tagged or not. */}
            <div className="mt-3 flex items-center justify-between gap-2">
              <p>
                <span className="tabular text-[1.75rem] font-medium leading-none tracking-[-0.02em]">{c.price}</span>
                <span className="ml-1 text-sm text-muted">{c.per}</span>
              </p>
              {c.current && <span className="chip !border-accent/25 !bg-accent/10 !text-accent">Current plan</span>}
              {c.suggested && <span className="chip">{status.usage.used > 0 ? "Fits your traffic" : "Good place to start"}</span>}
            </div>
            {c.note && <p className="mt-1 text-xs text-muted">{c.note}</p>}
            <ul className="mt-5 flex-1 space-y-2 text-sm">
              {planLines(c.plan).map((line) => (
                <li key={line} className="flex items-center gap-2.5">
                  <CheckIcon className="shrink-0 text-muted" width={14} height={14} />
                  {line}
                </li>
              ))}
            </ul>
            {c.action && (
              <form action={c.action === "checkout" ? checkout : changePlan} className="mt-6">
                <input type="hidden" name="planId" value={c.plan.id} />
                <input type="hidden" name="interval" value={interval} />
                {c.action === "checkout" && <input type="hidden" name="currency" value={currency.currency} />}
                <PlanSubmitButton
                  checkout={c.action === "checkout" ? { plan: c.plan.name, interval } : undefined}
                  disabled={!canBuy || c.scheduled}
                  title={!canBuy ? "Only owners and admins can change the plan" : undefined}
                  className={`btn w-full ${c.suggested ? "btn-primary" : ""}`}
                >
                  {c.cta}
                </PlanSubmitButton>
                {c.hint && <p className="mt-2 text-center text-xs text-muted">{c.hint}</p>}
              </form>
            )}
          </div>
        ))}
      </div>
      {largest && (
        <p className="mt-5 text-sm text-muted">
          Need more than {largest.name} events a month?{" "}
          <a href="mailto:support@logbeam.io" className="font-medium text-ink hover:underline">
            Email support@logbeam.io
          </a>
        </p>
      )}
    </section>
  );
}

const planLines = (p: Plan) => [
  `${p.sites} sites`,
  p.seats === 1 ? "1 seat" : `${p.seats} seats`,
  p.retentionMonths % 12 === 0 ? `${p.retentionMonths / 12} ${p.retentionMonths === 12 ? "year" : "years"} data retention` : `${p.retentionMonths} months data retention`,
];
