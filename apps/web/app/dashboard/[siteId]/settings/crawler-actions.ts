"use server";

import { revalidatePath } from "next/cache";
import { editableSite } from "@/lib/site-access";
import { getCurrentWorkspace } from "@/lib/auth";
import { crawlerKeys } from "@/lib/crawler-keys";

export interface CrawlerKeyState {
  error?: string;
  /** The new key. Only ever in the answer to the request that made it. */
  key?: string;
  revoked?: boolean;
}

export async function rotateCrawlerKey(_prev: CrawlerKeyState, form: FormData): Promise<CrawlerKeyState> {
  const access = await editableSite(form.get("siteId"));
  if (!access.ok) return { error: access.error };
  const workspace = await getCurrentWorkspace();
  const r = await crawlerKeys().rotate(workspace.id, access.siteId);
  if (!r.ok) return { error: "Site not found." };
  revalidatePath(`/dashboard/${access.siteId}/settings/crawlers`);
  return { key: r.value.key };
}

export async function revokeCrawlerKey(_prev: CrawlerKeyState, form: FormData): Promise<CrawlerKeyState> {
  const access = await editableSite(form.get("siteId"));
  if (!access.ok) return { error: access.error };
  const workspace = await getCurrentWorkspace();
  const r = await crawlerKeys().revoke(workspace.id, access.siteId);
  if (!r.ok) return { error: "Site not found." };
  revalidatePath(`/dashboard/${access.siteId}/settings/crawlers`);
  return { revoked: true };
}
