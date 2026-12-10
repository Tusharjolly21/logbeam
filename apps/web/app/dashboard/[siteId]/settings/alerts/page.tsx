import { BellIcon, CodeIcon } from "@/components/icons";
import { RowTile, SettingsGroup, SettingsIntro, SettingsRow } from "@/components/settings/settings-ui";
import { siteAlerts } from "@/lib/alerts";
import { toAlertRow } from "@/lib/alerts/view";
import { getCurrentWorkspace } from "@/lib/auth";
import { formatZonedDateTime } from "@/lib/format";
import { getSiteForPage } from "@/lib/sites";
import { viewerClock } from "@/lib/viewer-clock-server";
import { AlertRows } from "./alerts-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Traffic alerts · LogBeam" };

/** Traffic alerts: every alert as a row, a row to add one, and the API for scripts. */
export default async function AlertsPage({ params }: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await params;
  const { site } = await getSiteForPage(siteId);
  const clock = await viewerClock(site.timezone);
  const workspace = await getCurrentWorkspace();
  const canEdit = workspace.role !== "viewer";
  const service = siteAlerts();
  const alerts = (await service.list(site.id)).map(toAlertRow).map((a) => ({ ...a, lastFiredAt: a.lastFiredAt ? formatZonedDateTime(a.lastFiredAt, clock.zone) : null }));

  return (
    <div className="space-y-7 pb-4">
      <SettingsIntro icon={<BellIcon width={18} height={18} />} title="Traffic alerts">
        Hear about {site.domain} when a post takes off, or when visits drop because the script broke or the site went down.
      </SettingsIntro>

      <SettingsGroup
        title="Alerts"
        hint="Checked every 10 minutes, counting visitors like the dashboard does."
        footer={canEdit ? undefined : "Viewers can see the alerts but cannot change them."}
      >
        <AlertRows siteId={site.id} alerts={alerts} urlChannels={service.urlChannels} canEdit={canEdit} />
      </SettingsGroup>

      <SettingsGroup title="For developers">
        <SettingsRow
          icon={<RowTile><CodeIcon width={16} height={16} /></RowTile>}
          title="Manage alerts from a script"
          hint={
            <>
              <code className="font-mono text-ink">GET</code> and <code className="font-mono text-ink">POST /api/v1/alerts</code> with an access token that can make changes. Tokens add alerts but never remove them.
            </>
          }
        />
      </SettingsGroup>
    </div>
  );
}
