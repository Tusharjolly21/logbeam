"use server";

import type { AccessLevel } from "@logbeam/access-tokens";
import { revalidatePath } from "next/cache";
import { getCurrentWorkspace, requireUser } from "@/lib/auth";
import { accessTokens } from "@/lib/mcp";
import { oauth } from "@/lib/oauth";
import { parseAccess, parseExpiry, tokenErrorMessage } from "@/lib/mcp-core";

export interface TokenFormState {
  error?: string;
  /** The new token. The secret is returned once and never stored in plain text. */
  created?: { secret: string; name: string; access: AccessLevel; siteIds: string[] };
}

const canManage = (role: string) => role === "owner" || role === "admin";

export async function createToken(_prev: TokenFormState, form: FormData): Promise<TokenFormState> {
  const user = await requireUser();
  const workspace = await getCurrentWorkspace();
  if (!canManage(workspace.role)) return { error: "Only owners and admins can create access tokens." };
  const expiresInDays = parseExpiry(String(form.get("expiry") ?? ""));
  if (expiresInDays === undefined) return { error: tokenErrorMessage("invalid_expiry") };
  const access = parseAccess(form.get("access"));
  if (!access) return { error: tokenErrorMessage("invalid_scope") };
  const r = await accessTokens().create({
    workspaceId: workspace.id,
    userId: user.id,
    name: String(form.get("name") ?? ""),
    siteIds: form.getAll("siteIds").map(String),
    access,
    expiresInDays,
  });
  if (!r.ok) return { error: tokenErrorMessage(r.error) };
  revalidatePath("/settings/ai-access");
  return { created: { secret: r.secret, name: r.token.name, access, siteIds: r.token.siteIds } };
}

export async function revokeToken(form: FormData): Promise<void> {
  const workspace = await getCurrentWorkspace();
  if (!canManage(workspace.role)) return;
  await accessTokens().revoke(workspace.id, String(form.get("tokenId") ?? ""));
  revalidatePath("/settings/ai-access");
}

/** Disconnects an app connected with "Sign in". Owners and admins can disconnect any; others only their own. */
export async function disconnectApp(form: FormData): Promise<void> {
  const user = await requireUser();
  const workspace = await getCurrentWorkspace();
  const id = String(form.get("grantId") ?? "");
  const conn = (await oauth().listConnections(workspace.id)).find((c) => c.id === id);
  if (!conn || (!canManage(workspace.role) && conn.userId !== user.id)) return;
  await oauth().disconnect(workspace.id, id);
  revalidatePath("/settings/ai-access");
}
