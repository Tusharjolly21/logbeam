"use server";

import type { TeamResult } from "@logbeam/auth";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { confirmEmailFirst, currentSession } from "@/lib/auth";
import { teams } from "@/lib/teams";
import { teamErrorMessage } from "@/lib/teams-core";

export interface MemberActionState {
  error?: string;
  /** A short confirmation, e.g. "Invitation sent to bob@example.com." */
  done?: string;
}

const PATH = "/settings/members";

/** The signed-in member. Every action reads their role again in the teams service, never from the form. */
async function actor() {
  const s = await currentSession();
  if (!s) redirect("/login");
  confirmEmailFirst(s.user);
  return { userId: s.user.id, workspaceId: s.workspace.id };
}

const field = (form: FormData, name: string) => String(form.get(name) ?? "");

function settle(r: TeamResult<unknown>, done: string): MemberActionState {
  if (!r.ok) return { error: teamErrorMessage(r.error) };
  revalidatePath(PATH);
  return { done };
}

export async function inviteMember(_prev: MemberActionState, form: FormData): Promise<MemberActionState> {
  const email = field(form, "email").trim();
  return settle(await teams().invite(await actor(), email, field(form, "role")), `Invitation sent to ${email}.`);
}

/** Sends a fresh link (and a fresh 7 days) to an invited address. The old link stops working. */
export async function resendInvite(_prev: MemberActionState, form: FormData): Promise<MemberActionState> {
  const email = field(form, "email");
  return settle(await teams().invite(await actor(), email, field(form, "role")), `New invitation sent to ${email}.`);
}

export async function revokeInvite(_prev: MemberActionState, form: FormData): Promise<MemberActionState> {
  return settle(await teams().revokeInvite(await actor(), field(form, "inviteId")), "Invitation withdrawn.");
}

export async function changeRole(_prev: MemberActionState, form: FormData): Promise<MemberActionState> {
  return settle(await teams().changeRole(await actor(), field(form, "userId"), field(form, "role")), "Role changed.");
}

export async function removeMember(_prev: MemberActionState, form: FormData): Promise<MemberActionState> {
  return settle(await teams().removeMember(await actor(), field(form, "userId")), "Removed.");
}

export async function transferOwnership(_prev: MemberActionState, form: FormData): Promise<MemberActionState> {
  return settle(await teams().transferOwnership(await actor(), field(form, "userId")), "Ownership transferred. You are now an admin.");
}

/** Leaves the current workspace. The session moves to another workspace on the next page. */
export async function leaveWorkspace(_prev: MemberActionState): Promise<MemberActionState> {
  const me = await actor();
  const r = await teams().removeMember(me, me.userId);
  if (!r.ok) return { error: teamErrorMessage(r.error) };
  redirect("/dashboard");
}
