"use server";

import { revalidatePath } from "next/cache";
import { isRevenueProvider, type RevenueWebhookError } from "@logbeam/sites";
import { getCurrentWorkspace } from "@/lib/auth";
import { revenueWebhooks } from "@/lib/revenue-webhooks";
import { editableSite } from "@/lib/site-access";

export interface WebhookState {
  error?: string;
  saved?: boolean;
  disconnected?: boolean;
}

const MESSAGES: Record<RevenueWebhookError, string> = {
  not_found: "Site not found.",
  not_created: "Create the webhook URL first.",
  invalid_secret: "That is not a signing secret. It starts with whsec_ and is shown on the webhook endpoint's page at your payment provider.",
  needs_product_mode: "Switch the site to Product mode first, so payments can be tied to visitors.",
};

/** The checked site, provider and service for one form post, or the message to show. */
async function target(form: FormData) {
  const access = await editableSite(form.get("siteId"));
  if (!access.ok) return { error: access.error };
  const provider = form.get("provider");
  if (!isRevenueProvider(provider)) return { error: "Unknown provider." };
  const service = revenueWebhooks();
  if (!service) return { error: "Set LOGBEAM_SECRETS_KEY on the server first." };
  const workspace = await getCurrentWorkspace();
  return { siteId: access.siteId, provider, service, workspaceId: workspace.id };
}

export async function createWebhookEndpoint(_prev: WebhookState, form: FormData): Promise<WebhookState> {
  const t = await target(form);
  if ("error" in t) return { error: t.error };
  const r = await t.service.createEndpoint(t.workspaceId, t.siteId, t.provider);
  if (!r.ok) return { error: MESSAGES[r.error] };
  revalidatePath(`/dashboard/${t.siteId}/settings/revenue`);
  return {};
}

export async function saveWebhookSecret(_prev: WebhookState, form: FormData): Promise<WebhookState> {
  const t = await target(form);
  if ("error" in t) return { error: t.error };
  const r = await t.service.saveSecret(t.workspaceId, t.siteId, t.provider, String(form.get("secret") ?? ""));
  if (!r.ok) return { error: MESSAGES[r.error] };
  revalidatePath(`/dashboard/${t.siteId}/settings/revenue`);
  return { saved: true };
}

export async function disconnectWebhook(_prev: WebhookState, form: FormData): Promise<WebhookState> {
  const t = await target(form);
  if ("error" in t) return { error: t.error };
  const r = await t.service.disconnect(t.workspaceId, t.siteId, t.provider);
  if (!r.ok) return { error: MESSAGES[r.error] };
  revalidatePath(`/dashboard/${t.siteId}/settings/revenue`);
  return { disconnected: true };
}
