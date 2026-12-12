import { WorkspaceShell } from "@/components/app-header";
import { TrackOnLoad } from "@/components/analytics/track-on-load";
import { PageHeader } from "@/components/shell/page-header";
import { Notice } from "@/components/card";
import { getCurrentWorkspace, requireUser } from "@/lib/auth";
import { workspaceBilling } from "@/lib/billing";
import { canManageBilling, changeOutcomeMessage, checkoutErrorMessage } from "@/lib/billing-actions-core";
import { parseInterval } from "@/lib/billing-view";
import { billing } from "@/lib/billing";
import { CURRENCY_COOKIE, pricingCurrency } from "@/lib/marketing/price-currency";
import { cookies, headers } from "next/headers";
import { CurrentPlan, Plans } from "./sections";

export const dynamic = "force-dynamic";
export const metadata = { title: "Billing · LogBeam" };

type Search = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function BillingPage({ searchParams }: { searchParams: Search }) {
  const [user, workspace] = await Promise.all([requireUser(), getCurrentWorkspace()]);
  const sp = await searchParams;
  const interval = parseInterval(one(sp.interval));
  const error = checkoutErrorMessage(one(sp.error));
  const changed = changeOutcomeMessage(one(sp.changed));
  const now = new Date();
  const status = await workspaceBilling(workspace.id);
  const [h, jar] = await Promise.all([headers(), cookies()]);
  const currency = pricingCurrency(h.get("cf-ipcountry"), billing().provider, jar.get(CURRENCY_COOKIE)?.value);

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
                <TrackOnLoad event="checkout_completed" />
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
            <Plans status={status} now={now} interval={interval} canBuy={canManageBilling(workspace.role)} currency={currency} />
          </div>
        )}
      </WorkspaceShell>
    </>
  );
}
