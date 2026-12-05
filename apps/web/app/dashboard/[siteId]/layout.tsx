import { Suspense } from "react";
import { OnlineNow } from "@/components/online-now";
import { SiteSwitcher } from "@/components/site-switcher";
import { SiteTabs } from "@/components/site-tabs";
import { UsageBanner } from "@/components/usage-banner";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getSiteForPage, sites } from "@/lib/sites";
import { logout } from "../../login/actions";

export default async function SiteLayout({ children, params }: { children: React.ReactNode; params: Promise<{ siteId: string }> }) {
  const { siteId } = await params;
  const user = await requireUser();
  const { site, workspaceId } = await getSiteForPage(siteId);
  const all = await sites().list(workspaceId);
  const demo = !process.env.CLICKHOUSE_URL && process.env.LOGBEAM_DEMO_DATA === "1";

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <span className="text-lg font-semibold tracking-tight">LogBeam</span>
          <span className="text-muted">/</span>
          <SiteSwitcher current={site} sites={all} />
          <OnlineNow siteId={site.id} />
          {demo && <span className="rounded bg-accent/10 px-1.5 py-0.5 text-xs font-medium text-accent">Sample data</span>}
        </div>
        <form action={logout} className="flex items-center gap-3 text-sm text-muted">
          <Link href="/billing" className="hover:text-ink">
            Billing
          </Link>
          <span className="hidden sm:inline">{user.email}</span>
          <button type="submit" className="hover:text-ink">
            Log out
          </button>
        </form>
      </header>
      <UsageBanner workspaceId={workspaceId} />
      <div className="mb-5">
        <Suspense>
          <SiteTabs siteId={site.id} />
        </Suspense>
      </div>
      {children}
    </div>
  );
}
