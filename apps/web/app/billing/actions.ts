"use server";

import type { CheckoutError, Result } from "@logbeam/billing";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getCurrentWorkspace, requireUser } from "@/lib/auth";
import { billing } from "@/lib/billing";
import { canManageBilling, parseCheckoutForm, type CheckoutFormError } from "@/lib/billing-actions-core";
import { appUrl } from "@/lib/billing-core";

const fail = (error: CheckoutFormError): never => redirect(`/billing?error=${error}`);

/** Starts a Dodo checkout for the chosen plan and sends the browser there. */
export async function checkout(form: FormData): Promise<void> {
  const [user, workspace] = await Promise.all([requireUser(), getCurrentWorkspace()]);
  if (!canManageBilling(workspace.role)) return fail("forbidden");
  const input = parseCheckoutForm(form);
  if (!input) return fail("invalid_request");

  // redirect() works by throwing, so it must stay outside the try block.
  let result: Result<{ url: string }, CheckoutError>;
  try {
    result = await billing().service.startCheckout({
      workspaceId: workspace.id,
      customerEmail: user.email,
      returnUrl: `${appUrl(process.env, await headers())}/billing?checkout=done`,
      ...input,
    });
  } catch (e) {
    console.error("[billing] checkout failed", e);
    return fail("checkout_failed");
  }
  if (!result.ok) return fail(result.error);
  redirect(result.value.url);
}
