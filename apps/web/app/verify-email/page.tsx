import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { auth, currentUser } from "@/lib/auth";
import { AuthCard } from "../auth-card";
import { TrackOnLoad } from "@/components/analytics/track-on-load";
import { SIGNED_UP_PARAM } from "@/lib/analytics/track";
import { logout } from "../login/actions";
import { CheckIcon, InboxIcon, MailIcon } from "@/components/icons";
import { ResendVerification } from "@/components/resend-verification";
import { WaitForConfirmation } from "@/components/wait-for-confirmation";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Confirm your email · LogBeam", referrer: "no-referrer" };

/** Where a confirmed user lands, from the link or from the waiting page. */
const AFTER_CONFIRMING = "/dashboard";

/**
 * Two jobs. Opening the emailed link (`?token=`) confirms the address. Without a token it is the "check your
 * inbox" page that sign-up and every product page send an unconfirmed user to (lib/email-confirmation.ts).
 *
 * Nobody waits on a button: a browser that is signed in goes straight to the dashboard once the address is
 * confirmed (also when a mail scanner used the token first), and the waiting page watches its own session
 * (WaitForConfirmation) so it moves on by itself when the link is opened on a phone. A device that is not signed
 * in only gets the confirmation: the link never signs anyone in.
 */
export default async function VerifyEmailPage({ searchParams }: { searchParams: Promise<{ token?: string | string[]; [SIGNED_UP_PARAM]?: string | string[] }> }) {
  const { token, [SIGNED_UP_PARAM]: signedUp } = await searchParams;
  const hasToken = typeof token === "string" && token !== "";
  const result = hasToken ? await auth().service.verifyEmail(token) : null;
  const user = await currentUser();
  if (!user && !hasToken) redirect("/login");

  if (user && (result?.ok || user.emailVerifiedAt)) redirect(AFTER_CONFIRMING);

  if (result?.ok) {
    return (
      <AuthCard
        icon={<CheckIcon />}
        title="Email confirmed"
        subtitle="You're all set. If LogBeam is open on your computer, it has already moved on to your dashboard."
      >
        <Link href="/login" className="btn btn-primary w-full !py-2.5">
          Log in on this device
        </Link>
      </AuthCard>
    );
  }

  if (user) {
    return (
      <AuthCard
        icon={hasToken ? <MailIcon /> : <InboxIcon />}
        title={hasToken ? "This link does not work any more" : "Check your inbox"}
        subtitle={
          hasToken
            ? `Confirmation links work once and expire after 24 hours. Send a new one to ${user.email}.`
            : `We sent a link to ${user.email}. Open it to confirm your address and start using LogBeam.`
        }
      >
        {!hasToken && signedUp === "1" && <TrackOnLoad event="signup_completed" />}
        <div className="mb-4">
          <WaitForConfirmation next={AFTER_CONFIRMING} />
        </div>
        <ResendVerification email={user.email} />
        <p className="mt-4 text-center text-sm text-muted">Nothing there? Look in spam or promotions, or send it again.</p>
        <form action={logout} className="mt-6 border-t border-line pt-5 text-center text-sm text-muted">
          Wrong address?{" "}
          <button type="submit" className="font-medium text-accent underline-offset-4 hover:underline">
            Sign out
          </button>
        </form>
      </AuthCard>
    );
  }

  return (
    <AuthCard icon={<MailIcon />} title="This link does not work any more" subtitle="Confirmation links work once and expire after 24 hours.">
      <p className="text-sm text-muted">Log in to send a new one.</p>
      <Link href="/login" className="btn btn-primary mt-6 w-full !py-2.5">
        Log in
      </Link>
    </AuthCard>
  );
}
