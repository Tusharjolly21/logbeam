import type { Metadata } from "next";
import Link from "next/link";
import { logout } from "../login/actions";
import { AuthCard } from "../auth-card";
import { auth, currentSession } from "@/lib/auth";
import { teams } from "@/lib/teams";
import { ROLE_HELP, ROLE_LABEL } from "@/lib/teams-core";
import { InviteHero } from "./invite-hero";
import { AcceptForm, NewAccountForm } from "./invite-forms";
import { MailIcon } from "@/components/icons";

export const dynamic = "force-dynamic";
// The token is in the URL: never send it to another site in a Referer header.
export const metadata: Metadata = { title: "Join a workspace · LogBeam", referrer: "no-referrer" };

/**
 * Where an invitation email lands. Opening it changes nothing (mail scanners fetch links);
 * joining needs a click, as the invited address.
 */
export default async function InvitePage({ searchParams }: { searchParams: Promise<{ token?: string | string[] }> }) {
  const { token: raw } = await searchParams;
  const token = typeof raw === "string" ? raw : "";
  const invite = await teams().previewInvite(token);

  if (!invite) {
    return (
      <AuthCard icon={<MailIcon />} title="This invitation does not work" subtitle="It has expired, was withdrawn, or was already used.">
        <p className="text-sm text-muted">Invitations last 7 days and work once. Ask the person who invited you to send a new one.</p>
        <Link href="/login" className="btn btn-primary mt-6 w-full !py-2.5">
          Go to log in
        </Link>
      </AuthCard>
    );
  }

  const here = `/invite?token=${encodeURIComponent(token)}`;
  const subtitle = `${ROLE_HELP[invite.role]} The invitation is for ${invite.email}.`;
  const hero = (
    <InviteHero inviter={invite.invitedById && invite.invitedByEmail ? { id: invite.invitedById, email: invite.invitedByEmail, name: invite.invitedByName } : null} invitee={invite.email} workspaceName={invite.workspaceName} workspaceId={invite.workspaceId} role={ROLE_LABEL[invite.role]} />
  );
  const session = await currentSession();

  if (session) {
    if (session.user.email.toLowerCase() !== invite.email.toLowerCase()) {
      return (
        <AuthCard hero={hero} title={`Join ${invite.workspaceName}`} subtitle={subtitle}>
          <p className="text-sm text-muted">
            This invitation is for <span className="font-medium text-ink">{invite.email}</span>, but you are logged in as{" "}
            <span className="font-medium text-ink">{session.user.email}</span>. Log out, then log in or sign up as {invite.email}.
          </p>
          <form action={logout} className="mt-6">
            <input type="hidden" name="next" value={here} />
            <button type="submit" className="btn btn-primary w-full !py-2.5">
              Log out and continue
            </button>
          </form>
        </AuthCard>
      );
    }
    return (
      <AuthCard hero={hero} title={`Join ${invite.workspaceName}`} subtitle={subtitle}>
        <AcceptForm token={token} workspaceName={invite.workspaceName} />
      </AuthCard>
    );
  }

  // Only someone holding the emailed link sees whether that address has an account.
  const hasAccount = !!(await auth().store.findUserByEmail(invite.email));
  if (hasAccount) {
    return (
      <AuthCard hero={hero} title={`Join ${invite.workspaceName}`} subtitle={subtitle}>
        <p className="text-sm text-muted">
          Log in as <span className="font-medium text-ink">{invite.email}</span> to accept.
        </p>
        <Link href={`/login?next=${encodeURIComponent(here)}&email=${encodeURIComponent(invite.email)}`} className="btn btn-primary mt-6 w-full !py-2.5">
          Log in to accept
        </Link>
      </AuthCard>
    );
  }
  return (
    <AuthCard hero={hero} title={`Join ${invite.workspaceName}`} subtitle={`${ROLE_HELP[invite.role]} Choose a password to create your account.`}>
      <NewAccountForm token={token} email={invite.email} />
      <p className="mt-8 text-center text-sm text-muted">
        Already have an account?{" "}
        <Link href={`/login?next=${encodeURIComponent(here)}`} className="font-medium text-accent hover:underline">
          Log in
        </Link>
      </p>
    </AuthCard>
  );
}
