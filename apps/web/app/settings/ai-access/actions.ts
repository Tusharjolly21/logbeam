"use server";

import { revalidatePath } from "next/cache";
import { getCurrentWorkspace, requireUser } from "@/lib/auth";
import { accessTokens } from "@/lib/mcp";
import { parseExpiry, tokenErrorMessage } from "@/lib/mcp-core";

export interface TokenFormState {
  error?: string;
  /** The new secret. Returned once, never stored in plain text. */
  secret?: string;
  name?: string;
}

const canManage = (role: string) => role === "owner" || role === "admin";

export async function createToken(_prev: TokenFormState, form: FormData): Promise<TokenFormState> {
  const user = await requireUser();
  const workspace = await getCurrentWorkspace();
  if (!canManage(workspace.role)) return { error: "Only owners and admins can create access tokens." };
  const expiresInDays = parseExpiry(String(form.get("expiry") ?? ""));
  if (expiresInDays === undefined) return { error: tokenErrorMessage("invalid_expiry") };
  const r = await accessTokens().create({
    workspaceId: workspace.id,
    userId: user.id,
    name: String(form.get("name") ?? ""),
    siteIds: form.getAll("siteIds").map(String),
    expiresInDays,
  });
  if (!r.ok) return { error: tokenErrorMessage(r.error) };
  revalidatePath("/settings/ai-access");
  return { secret: r.secret, name: r.token.name };
}

export async function revokeToken(form: FormData): Promise<void> {
  const workspace = await getCurrentWorkspace();
  if (!canManage(workspace.role)) return;
  await accessTokens().revoke(workspace.id, String(form.get("tokenId") ?? ""));
  revalidatePath("/settings/ai-access");
}
