import { BellIcon, CodeIcon } from "@/components/icons";
import { RowTile, SettingsGroup, SettingsIntro, SettingsRow } from "@/components/settings/settings-ui";
import { alertRecipients } from "@/lib/alert-emails";
import { MAX_EXTRA_RECIPIENTS } from "@/lib/alert-emails/types";
import { slotsLeft, toRecipientRow } from "@/lib/alert-emails/view";
import { siteAlerts } from "@/lib/alerts";
import { toAlertRow } from "@/lib/alerts/view";
import { auth, getCurrentWorkspace } from "@/lib/auth";
import { formatShortDateTime, formatZonedDateTime } from "@/lib/format";
import { getSiteForPage } from "@/lib/sites";
import { viewerClock } from "@/lib/viewer-clock-server";
import { AlertRows } from "./alerts-form";
import { RecipientRows } from "./recipients-form";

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
  const now = new Date();
  const [stored, extras, admins] = await Promise.all([service.list(site.id), alertRecipients().list(site.id), auth().store.listWorkspaceAdmins(site.workspaceId)]);
  const recipients = extras.map((r) => toRecipientRow(r, now, (d) => formatShortDateTime(d.toISOString(), clock.zone, now)));
  const confirmed = recipients.filter((r) => r.state === "active").length;
  const alerts = stored.map((a) => toAlertRow(a, confirmed)).map((a) => ({ ...a, lastFiredAt: a.lastFiredAt ? formatZonedDateTime(a.lastFiredAt, clock.zone) : null }));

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

      <SettingsGroup
        id="recipients"
        title="Who gets alert emails"
        hint="Email alerts above, and emails when the site stops being counted."
        footer={canEdit ? undefined : "Viewers can see who gets alerts but cannot change it."}
      >
        <RecipientRows siteId={site.id} admins={admins.length} recipients={recipients} full={extras.length >= MAX_EXTRA_RECIPIENTS} slots={slotsLeft(extras.length)} canEdit={canEdit} />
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
