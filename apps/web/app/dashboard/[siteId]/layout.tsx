import { Suspense } from "react";
import { AppShell } from "@/components/shell/app-shell";
import { SiteHealthBanner } from "@/components/site-health-banner";
import { SiteStatusChip } from "@/components/site-status-chip";
import { TimeZonePrompt } from "@/components/time-zone-prompt";
import { UsageBanner } from "@/components/usage-banner";
import { VerifyEmailBanner } from "@/components/verify-email-banner";
import { DemoShell } from "@/components/shell/demo-shell";
import { confirmEmailFirst, currentUser, requireUser } from "@/lib/auth";
import { isPublicDemo } from "@/lib/demo/public-demo";
import { mail } from "@/lib/mail";
import { getSiteForPage } from "@/lib/sites";

export default async function SiteLayout({ children, params }: { children: React.ReactNode; params: Promise<{ siteId: string }> }) {
  const { siteId } = await params;
  // The public demo opens without an account, in its own frame.
  if (isPublicDemo(siteId)) {
    const { site } = await getSiteForPage(siteId);
    return (
      <DemoShell site={site} signedIn={(await currentUser()) != null}>
        {children}
      </DemoShell>
    );
  }
  const user = await requireUser();
  confirmEmailFirst(user);
  const { site, workspaceId, role } = await getSiteForPage(siteId);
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
          {demo && <span className="chip">Sample data</span>}
        </>
      }
    >
      {askToVerify && <VerifyEmailBanner email={user.email} />}
      <Suspense>
        <UsageBanner workspaceId={workspaceId} />
      </Suspense>
      <Suspense>
        <SiteHealthBanner site={{ id: site.id, domain: site.domain, timezone: site.timezone, mode: site.mode, publicKey: site.publicKey }} />
      </Suspense>
      <TimeZonePrompt siteId={site.id} siteTimeZone={site.timezone} canEdit={role !== "viewer"} />
      {children}
    </AppShell>
  );
}
