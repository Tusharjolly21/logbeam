"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth, currentSession } from "@/lib/auth";
import { authErrorMessage, rateLimitClient, SESSION_COOKIE } from "@/lib/auth-core";
import { teams } from "@/lib/teams";
import { teamErrorMessage } from "@/lib/teams-core";
import { setSessionCookie } from "../login/actions";

export interface InviteActionState {
  error?: string;
}

/** Signed in as the invited address: join the workspace and switch this session to it. */
export async function acceptInvite(_prev: InviteActionState, form: FormData): Promise<InviteActionState> {
  const session = await currentSession();
  const token = String(form.get("token") ?? "");
  if (!session) redirect(`/login?next=${encodeURIComponent(`/invite?token=${token}`)}`);
  const r = await teams().acceptInvite(token, session.user);
  if (!r.ok) return { error: teamErrorMessage(r.error) };
  const cookie = (await cookies()).get(SESSION_COOKIE)?.value;
  if (cookie) await auth().service.switchWorkspace(cookie, r.value.workspaceId);
  redirect("/dashboard");
}

/**
 * Someone new: create their account for the invited address (sign-up need not be open, the
 * invitation is the permission), join, and sign in. Opening the emailed link proves the address.
 */
export async function joinWithNewAccount(_prev: InviteActionState, form: FormData): Promise<InviteActionState> {
  const token = String(form.get("token") ?? "");
  const password = String(form.get("password") ?? "");
  if (password !== String(form.get("confirm") ?? "")) return { error: "The two passwords do not match." };
  const invite = await teams().previewInvite(token);
  if (!invite) return { error: teamErrorMessage("invalid_invite") };

  const { service } = auth();
  const created = await service.createAccount(invite.email, password, { verified: true, limitKey: rateLimitClient(await headers()) ?? "unknown" });
  if (!created.ok) {
    return { error: created.error === "email_taken" ? "An account with this email already exists. Log in to accept." : authErrorMessage(created.error) };
  }
  const joined = await teams().acceptInvite(token, created.value);
  // The invitation was withdrawn in the moment between: the account exists, and signing in gives it a workspace of its own.
  if (!joined.ok) return { error: `${teamErrorMessage(joined.error)} Your account was created: log in to use it.` };
  const s = await service.startSession(created.value.id, joined.value.workspaceId);
  if (!s.ok) redirect("/login");
  await setSessionCookie(s.value.token, s.value.expiresAt);
  redirect("/dashboard");
}
