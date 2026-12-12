import type { Metadata } from "next";
import { BellIcon } from "@/components/icons";
import { alertRecipients } from "@/lib/alert-emails";
import { siteStore } from "@/lib/sites";
import { AuthCard } from "../../auth-card";
import { stopAlerts } from "../actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Stop alert emails · LogBeam", referrer: "no-referrer", robots: { index: false } };

/**
 * Opened from the "Stop alerts" link at the bottom of an alert sent to an extra address. Opening it changes nothing
 * (mail scanners open every link): the person presses the button. The inbox's own Unsubscribe button posts to
 * /api/alert-emails/stop instead.
 */
export default async function StopAlertsPage({ searchParams }: { searchParams: Promise<{ token?: string | string[]; done?: string | string[] }> }) {
  const { token } = await searchParams;
  const recipient = await alertRecipients().lookupStop(token);
  const site = recipient ? await siteStore().getById(recipient.siteId) : null;

  if (!recipient || !site) {
    return <AuthCard icon={<BellIcon />} title="Nothing to stop" subtitle="This address is no longer on the alert list, or the link is not complete. You won't get alert emails from this site.">{null}</AuthCard>;
  }
  if (recipient.stoppedAt) {
    return <AuthCard icon={<BellIcon />} title="Alerts stopped" subtitle={`${recipient.email} won't get any more alert emails about ${site.domain}. Ask the site's owner to add you again if you change your mind.`}>{null}</AuthCard>;
  }
  return (
    <AuthCard icon={<BellIcon />} title={`Stop alerts about ${site.domain}?`} subtitle={`${recipient.email} will stop getting emails about traffic spikes, drops and counting problems on ${site.domain}.`}>
      <form action={stopAlerts}>
        <input type="hidden" name="token" value={recipient.stopToken} />
        <button type="submit" className="btn btn-primary w-full !py-2.5">
          Stop alerts
        </button>
      </form>
    </AuthCard>
  );
}
