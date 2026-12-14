"use server";

import type { CheckoutError, Result } from "@logbeam/billing";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getCurrentWorkspace, requireUser } from "@/lib/auth";
import { billing } from "@/lib/billing";
import { canManageBilling, changeOutcome, parseCheckoutForm, type ChangeOutcome, type CheckoutFormError } from "@/lib/billing-actions-core";
import { clientIp } from "@/lib/auth-core";
import { appUrl } from "@/lib/billing-core";
import { checkoutCurrency } from "@/lib/marketing/price-currency";

// redirect() works by throwing, so every redirect below stays outside the try blocks.
const fail = (error: CheckoutFormError): never => redirect(`/billing?error=${error}`);
const done = (outcome: ChangeOutcome): never => redirect(`/billing?changed=${outcome}`);

/** The current workspace, if the signed-in user may spend its money. */
async function managedWorkspace() {
  const [user, workspace] = await Promise.all([requireUser(), getCurrentWorkspace()]);
  if (!canManageBilling(workspace.role)) return fail("forbidden");
  return { user, workspace };
}

/** Calls the payment provider; a network or API failure becomes a friendly error instead of a crash. */
async function reach<T>(what: string, fn: () => Promise<T>): Promise<T | null> {
  try {
    return await fn();
  } catch (e) {
    console.error(`[billing] ${what} failed`, e);
    return null;
  }
}

/** Starts the payment provider's checkout for the chosen plan and sends the browser there. */
export async function checkout(form: FormData): Promise<void> {
  const { user, workspace } = await managedWorkspace();
  const input = parseCheckoutForm(form);
  if (!input) return fail("invalid_request");
  const h = await headers();
  const returnUrl = `${appUrl(process.env, h)}/billing?checkout=done`;
  // The buyer's address and country let the provider charge in their own currency and work out their tax; each is
  // left out unless it is real (Cloudflare's country is XX when unknown).
  const customerIpAddress = clientIp(h);
  const customerCountry = h.get("cf-ipcountry");
  // The currency picked on the Billing page, if this buyer may pay in it (never one cheaper than their country's).
  const currency = checkoutCurrency(customerCountry, billing().provider, String(form.get("currency") ?? ""));
  const result: Result<{ url: string }, CheckoutError> | null = await reach("checkout", () =>
    billing().service.startCheckout({ workspaceId: workspace.id, customerEmail: user.email, returnUrl, customerIpAddress, customerCountry, currency, ...input }),
  );
  if (!result) return fail("checkout_failed");
  if (!result.ok) return fail(result.error);
  redirect(result.value.url);
}

/** Moves a paying workspace to another plan: upgrades now, downgrades at the renewal. */
export async function changePlan(form: FormData): Promise<void> {
  const { workspace } = await managedWorkspace();
  const input = parseCheckoutForm(form);
  if (!input) return fail("invalid_request");
  const service = billing().service;
  const before = await service.getSubscription(workspace.id);
  const result = await reach("plan change", () => service.changePlan({ workspaceId: workspace.id, ...input }));
  if (!result) return fail("change_failed");
  if (!result.ok) return fail(result.error);
  done(changeOutcome(result.value, !!before?.scheduledChange));
}

/** Drops a downgrade waiting for the renewal. */
export async function keepCurrentPlan(): Promise<void> {
  const { workspace } = await managedWorkspace();
  const result = await reach("dropping a scheduled change", () => billing().service.cancelScheduledChange(workspace.id));
  if (!result) return fail("change_failed");
  if (!result.ok) return fail(result.error);
  done("kept");
}

/** Cancels at the end of the paid period. */
export async function cancelPlan(): Promise<void> {
  const { workspace } = await managedWorkspace();
  const result = await reach("cancellation", () => billing().service.setCancelAtPeriodEnd(workspace.id, true));
  if (!result) return fail("change_failed");
  if (!result.ok) return fail(result.error);
  done("cancelling");
}

/** Takes a pending cancellation back. */
export async function resumePlan(): Promise<void> {
  const { workspace } = await managedWorkspace();
  const result = await reach("resuming", () => billing().service.setCancelAtPeriodEnd(workspace.id, false));
  if (!result) return fail("change_failed");
  if (!result.ok) return fail(result.error);
  done("resumed");
}

/** Sends the browser to the payment provider's portal (card, invoices, billing address). */
export async function openPortal(): Promise<void> {
  const { workspace } = await managedWorkspace();
  const returnUrl = `${appUrl(process.env, await headers())}/billing`;
  const result = await reach("portal", () => billing().service.openPortal(workspace.id, returnUrl));
  if (!result) return fail("change_failed");
  if (!result.ok) return fail(result.error);
  redirect(result.value.url);
}
