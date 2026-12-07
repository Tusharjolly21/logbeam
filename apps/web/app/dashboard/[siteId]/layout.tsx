import { Suspense } from "react";
import { AppHeader, PageContainer } from "@/components/app-header";
import { OnlineNow } from "@/components/online-now";
import { SiteStatusChip } from "@/components/site-status-chip";
import { SiteSwitcher } from "@/components/site-switcher";
import { SiteTabs } from "@/components/site-tabs";
import { UsageBanner } from "@/components/usage-banner";
import { requireUser } from "@/lib/auth";
import { getSiteForPage, sites } from "@/lib/sites";

export default async function SiteLayout({ children, params }: { children: React.ReactNode; params: Promise<{ siteId: string }> }) {
  const { siteId } = await params;
  const user = await requireUser();
  const { site, workspaceId } = await getSiteForPage(siteId);
  const all = await sites().list(workspaceId);
  const demo = !process.env.CLICKHOUSE_URL && process.env.LOGBEAM_DEMO_DATA === "1";

  return (
    <>
      <AppHeader email={user.email}>
        <SiteSwitcher current={site} sites={all} />
        <Suspense>
          <SiteStatusChip siteId={site.id} />
        </Suspense>
        <OnlineNow siteId={site.id} />
        {demo && <span className="chip hidden !border-accent/25 !bg-accent/10 !text-accent sm:inline-flex">Sample data</span>}
      </AppHeader>
      <PageContainer>
        <UsageBanner workspaceId={workspaceId} />
        <div className="mb-6">
          <Suspense>
            <SiteTabs siteId={site.id} />
          </Suspense>
        </div>
        {children}
      </PageContainer>
    </>
  );
}
