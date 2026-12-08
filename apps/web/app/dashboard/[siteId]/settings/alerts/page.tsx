import Link from "next/link";
import { BellIcon } from "@/components/icons";
import { SectionTitle } from "@/components/section-title";
import { siteAlerts } from "@/lib/alerts";
import { toAlertRow } from "@/lib/alerts/view";
import { getCurrentWorkspace } from "@/lib/auth";
import { formatDateTime } from "@/lib/format";
import { getSiteForPage } from "@/lib/sites";
import { AlertsForm } from "./alerts-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Traffic alerts · LogBeam" };

export default async function AlertsPage({ params }: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await params;
  const { site } = await getSiteForPage(siteId);
  const workspace = await getCurrentWorkspace();
  const canEdit = workspace.role !== "viewer";
  const service = siteAlerts();
  const timeZone = site.timezone ?? "UTC";
  const alerts = (await service.list(site.id)).map(toAlertRow).map((a) => ({ ...a, lastFiredAt: a.lastFiredAt ? formatDateTime(a.lastFiredAt, timeZone) : null }));

  return (
    <div className="max-w-3xl space-y-5">
      <Link href={`/dashboard/${site.id}/settings`} className="text-sm text-muted hover:text-ink">
        ← Site settings
      </Link>

      <section className="card p-5 sm:p-6">
        <SectionTitle icon={<BellIcon />} tone="orange">Traffic alerts</SectionTitle>
        <p className="mt-1 text-sm leading-relaxed text-muted">
          Hear about {site.domain} when something changes: a spike while a post takes off, or a drop when the tracking script breaks or the site goes down. Visitors are counted as the dashboard counts them, checked every 10 minutes.
        </p>
        <AlertsForm siteId={site.id} alerts={alerts} urlChannels={service.urlChannels} canEdit={canEdit} />
        {!canEdit && <p className="mt-3 text-sm text-muted">Viewers can see the alerts but cannot change them.</p>}
      </section>

      <p className="px-1 text-xs leading-relaxed text-muted">
        Scripts can add alerts too, with an access token that can make changes: <code className="text-ink">GET</code> and <code className="text-ink">POST /api/v1/alerts</code>. Tokens can add alerts but never remove them.
      </p>
    </div>
  );
}
