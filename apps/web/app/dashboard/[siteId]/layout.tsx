import { Suspense } from "react";
import { OnlineNow } from "@/components/online-now";
import { AppShell } from "@/components/shell/app-shell";
import { SiteStatusChip } from "@/components/site-status-chip";
import { UsageBanner } from "@/components/usage-banner";
import { VerifyEmailBanner } from "@/components/verify-email-banner";
import { confirmEmailFirst, requireUser } from "@/lib/auth";
import { mail } from "@/lib/mail";
import { getSiteForPage } from "@/lib/sites";

export default async function SiteLayout({ children, params }: { children: React.ReactNode; params: Promise<{ siteId: string }> }) {
  const { siteId } = await params;
  const user = await requireUser();
  confirmEmailFirst(user);
  const { site, workspaceId } = await getSiteForPage(siteId);
  // A self-host without a mail provider cannot deliver the link, so asking would only nag.
  const demo = !process.env.CLICKHOUSE_URL && process.env.LOGBEAM_DEMO_DATA === "1";
  const askToVerify = !user.emailVerifiedAt && (mail().delivers || process.env.NODE_ENV !== "production");

  return (
    <AppShell
      email={user.email}
      site={site}
      status={
        <>
          <Suspense>
            <SiteStatusChip siteId={site.id} />
          </Suspense>
          <OnlineNow siteId={site.id} />
          {demo && <span className="chip">Sample data</span>}
        </>
      }
    >
      {askToVerify && <VerifyEmailBanner email={user.email} />}
      <Suspense>
        <UsageBanner workspaceId={workspaceId} />
      </Suspense>
      {children}
    </AppShell>
  );
}
