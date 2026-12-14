import type { BillingInterval, CheckoutError, PlanChangeAccepted, SubscriptionChangeError } from "@logbeam/billing";
import type { Role } from "@logbeam/auth";
import { SUPPORT_EMAIL } from "./marketing/company";

export type CheckoutFormError = CheckoutError | SubscriptionChangeError | "forbidden" | "invalid_request" | "checkout_failed" | "change_failed";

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
  already_subscribed: "This workspace already has a plan or a trial. Pick another plan below to switch to it.",
  billing_disabled: "Billing is not enabled on this server.",
  payments_not_live: `We're still switching on payments, so trials can't start just yet. Please try again later today, or write to ${SUPPORT_EMAIL} and we'll tell you as soon as it's ready.`,
  forbidden: "Only workspace owners and admins can change the plan.",
  invalid_request: "Something was wrong with that request. Please try again.",
  checkout_failed: "We couldn't reach the payment provider. Please try again in a minute.",
  change_failed: "We couldn't reach the payment provider, so nothing changed. Please try again in a minute.",
  not_subscribed: "This workspace has no paid plan to change. Choose a plan to start one.",
  payment_issue: "Your last payment didn't go through. Update your payment method first, then change the plan.",
  cancelling: "This plan is set to cancel. Resume it first, then change the plan.",
  same_plan: "You're already on that plan.",
  nothing_scheduled: "There was no plan change waiting.",
  no_customer: "There's no payment account for this workspace yet. It appears after the first payment.",
  provider_conflict: "A previous change is still being processed. Please try again in a few minutes.",
};

/** What the page confirms after a change the provider accepted. The plan itself updates when the provider confirms. */
export type ChangeOutcome = "upgraded" | "scheduled" | "switched_in_trial" | "kept" | "cancelling" | "resumed";

export const changeOutcome = (accepted: PlanChangeAccepted, wasScheduled: boolean): ChangeOutcome =>
  accepted.timing === "period_end" ? "scheduled" : accepted.timing === "trial" ? "switched_in_trial" : wasScheduled ? "kept" : "upgraded";

const OUTCOMES: Record<ChangeOutcome, { title: string; body: string }> = {
  upgraded: { title: "Plan upgraded", body: "The new limits apply as soon as the payment is confirmed, usually within a minute." },
  scheduled: { title: "Plan change scheduled", body: "You keep your current plan until the renewal date, then the new plan starts." },
  switched_in_trial: { title: "Plan changed", body: "Your free trial continues on the new plan, ending on the same day. Nothing is charged before then." },
  kept: { title: "Staying on your plan", body: "The scheduled change was dropped. Your plan renews as it is." },
  cancelling: { title: "Plan cancelled", body: "It stays active until the end of the paid period and won't renew. You can resume it any time before then." },
  resumed: { title: "Plan resumed", body: "It will renew as usual." },
};

export const changeOutcomeMessage = (code: string | undefined) =>
  code && Object.hasOwn(OUTCOMES, code) ? OUTCOMES[code as ChangeOutcome] : null;

export const checkoutErrorMessage = (code: string | undefined): string | null =>
  code && Object.hasOwn(MESSAGES, code) ? MESSAGES[code as CheckoutFormError] : null;
