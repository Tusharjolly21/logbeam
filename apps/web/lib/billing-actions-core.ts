import type { BillingInterval, CheckoutError } from "@logbeam/billing";
import type { Role } from "@logbeam/auth";

export type CheckoutFormError = CheckoutError | "forbidden" | "invalid_request" | "checkout_failed";

/** Only owners and admins can spend the workspace's money. */
export const canManageBilling = (role: Role) => role === "owner" || role === "admin";

export function parseCheckoutForm(form: FormData): { planId: string; interval: BillingInterval } | null {
  const planId = String(form.get("planId") ?? "");
  const interval = String(form.get("interval") ?? "");
  if (!/^[a-z0-9_-]{1,32}$/.test(planId) || (interval !== "month" && interval !== "year")) return null;
  return { planId, interval };
}

const MESSAGES: Record<CheckoutFormError, string> = {
  unknown_plan: "That plan doesn't exist.",
  already_subscribed: "This workspace already has a paid plan. Plan changes are coming soon; email support@logbeam.io meanwhile.",
  billing_disabled: "Billing is not enabled on this server.",
  forbidden: "Only workspace owners and admins can change the plan.",
  invalid_request: "Something was wrong with that request. Please try again.",
  checkout_failed: "We couldn't reach the payment provider. Please try again in a minute.",
};

export const checkoutErrorMessage = (code: string | undefined): string | null =>
  code && code in MESSAGES ? MESSAGES[code as CheckoutFormError] : null;
