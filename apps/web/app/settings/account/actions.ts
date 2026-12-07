"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { auth, currentSession } from "@/lib/auth";
import { SESSION_COOKIE } from "@/lib/auth-core";
import { accountErrorMessage } from "@/lib/account-core";
import { accountDeletion } from "@/lib/account";
import { setSessionCookie } from "../../login/actions";

export interface AccountFormState {
  error?: string;
  done?: string;
}

async function session() {
  const s = await currentSession();
  if (!s) redirect("/login");
  return s;
}

export async function saveProfile(_prev: AccountFormState, form: FormData): Promise<AccountFormState> {
  const { user } = await session();
  const r = await auth().service.updateProfile(user.id, String(form.get("name") ?? ""));
  if (!r.ok) return { error: accountErrorMessage(r.error) };
  revalidatePath("/settings/account");
  return { done: "Saved." };
}

export async function changePassword(_prev: AccountFormState, form: FormData): Promise<AccountFormState> {
  const { user, workspace } = await session();
  const next = String(form.get("password") ?? "");
  if (next !== String(form.get("confirm") ?? "")) return { error: "The two new passwords do not match." };
  const r = await auth().service.changePassword(user.id, workspace.id, String(form.get("current") ?? ""), next);
  if (!r.ok) return { error: accountErrorMessage(r.error) };
  // Every session ended, this one included; carry on in the new one.
  await setSessionCookie(r.value.token, r.value.expiresAt);
  return { done: "Password changed. You were signed out on every other device." };
}

export async function deleteAccount(_prev: AccountFormState, form: FormData): Promise<AccountFormState> {
  const { user } = await session();
  if (form.get("understood") !== "on") return { error: "Tick the box to confirm." };
  // Checked again here, not only when the page was drawn: a plan may have started since.
  const view = await accountDeletion(user.id);
  if (view.blockers.length) return { error: "Something still needs doing first: see the list above." };
  const r = await auth().service.deleteAccount(user.id, String(form.get("password") ?? ""));
  if (!r.ok) return { error: accountErrorMessage(r.error) };
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login?deleted=1");
}
