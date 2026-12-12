import type { Metadata } from "next";
import { BellIcon } from "@/components/icons";
import { alertRecipients } from "@/lib/alert-emails";
import { siteStore } from "@/lib/sites";
import { AuthCard } from "../../auth-card";
import { answerConfirmation } from "../actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Alert emails · LogBeam", referrer: "no-referrer", robots: { index: false } };

type Params = Promise<{ token?: string | string[]; done?: string | string[] }>;

/**
 * Opened from the button in a confirmation email. Opening it changes nothing (mail scanners open every link): the
 * person presses Confirm, or says no, which also stops the address from being asked again.
 */
export default async function ConfirmAlertsPage({ searchParams }: { searchParams: Params }) {
  const { token, done } = await searchParams;
  const found = await alertRecipients().lookupConfirm(token);
  const site = found.state === "invalid" ? null : await siteStore().getById(found.recipient.siteId);

  if (found.state === "invalid" || !site) {
    return <AuthCard icon={<BellIcon />} title="This link does not work" subtitle="It is not complete, or the address was removed from the alert list. Ask the site's owner to add you again if you still want alerts." >{null}</AuthCard>;
  }
  const { recipient } = found;
  if (found.state === "active") {
    const fresh = typeof done === "string";
    return (
      <AuthCard
        icon={<BellIcon />}
        title={fresh ? "You're on the alert list" : "Already confirmed"}
        subtitle={`${recipient.email} gets an email when traffic on ${site.domain} spikes or drops, and when the site stops being counted. Every alert has a link that stops them.`}
      >
        {null}
      </AuthCard>
    );
  }
  if (found.state === "stopped") {
    return <AuthCard icon={<BellIcon />} title="No alerts will be sent" subtitle={`${recipient.email} won't get alert emails about ${site.domain}, and the site can't ask again by resending the link.`}>{null}</AuthCard>;
  }
  if (found.state === "expired") {
    return <AuthCard icon={<BellIcon />} title="This link has expired" subtitle={`Confirmation links work for 7 days. Ask the owner of ${site.domain} to send a new one if you still want alerts.`}>{null}</AuthCard>;
  }

  return (
    <AuthCard icon={<BellIcon />} title={`Get alerts about ${site.domain}?`} subtitle={`${recipient.email} would get an email when traffic spikes or drops, and when the site stops being counted. You can stop them from any alert.`}>
      <form action={answerConfirmation} className="space-y-3">
        <input type="hidden" name="token" value={token as string} />
        <button type="submit" className="btn btn-primary w-full !py-2.5">
          Confirm alerts
        </button>
        <button type="submit" name="answer" value="no" className="btn w-full !py-2.5">
          No, don't send me these
        </button>
      </form>
    </AuthCard>
  );
}
