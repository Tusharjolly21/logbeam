import type { Metadata } from "next";
import Link from "next/link";
import { isReportFrequency, isTokenShaped, reportStore } from "@/lib/reports";
import { siteStore } from "@/lib/sites";
import { AuthCard } from "../auth-card";
import { unsubscribe } from "./actions";
import { BellIcon } from "@/components/icons";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Email reports · LogBeam", referrer: "no-referrer", robots: { index: false } };

const MANAGE = (
  <Link href="/settings/notifications" className="btn btn-primary w-full !py-2.5">
    Manage email reports
  </Link>
);

/**
 * Opened from the link at the bottom of a report. Opening it changes nothing (mail scanners open
 * every link): the person presses the button. The inbox's own Unsubscribe button posts to
 * /api/unsubscribe instead.
 */
export default async function UnsubscribePage({ searchParams }: { searchParams: Promise<{ token?: string | string[]; done?: string | string[] }> }) {
  const { token, done } = await searchParams;

  if (typeof done === "string") {
    const what = done === "all" ? "You will not get any more email reports from LogBeam." : isReportFrequency(done) ? `You will not get this ${done} report any more.` : "You are unsubscribed.";
    return (
      <AuthCard icon={<BellIcon />} title="You are unsubscribed" subtitle={`${what} Changed your mind? Turn reports back on under Settings, Notifications.`}>
        {MANAGE}
      </AuthCard>
    );
  }

  const sub = isTokenShaped(token) ? await reportStore().findByToken(token) : null;
  const site = sub ? await siteStore().getById(sub.siteId) : null;
  if (!sub || !site) {
    return (
      <AuthCard icon={<BellIcon />} title="Nothing to unsubscribe from" subtitle="This report is already off, or the link is not complete. You can see every report you get on the Notifications page.">
        {MANAGE}
      </AuthCard>
    );
  }

  return (
    <AuthCard icon={<BellIcon />} title={`Stop the ${sub.frequency} report?`} subtitle={`You will stop getting the ${sub.frequency} email report for ${site.name} (${site.domain}). Your other reports stay as they are.`}>
      <form action={unsubscribe} className="space-y-3">
        <input type="hidden" name="token" value={sub.unsubscribeToken} />
        <button type="submit" className="btn btn-primary w-full !py-2.5">
          Unsubscribe
        </button>
        <button type="submit" name="scope" value="all" className="btn w-full !py-2.5">
          Stop all my email reports
        </button>
      </form>
    </AuthCard>
  );
}
