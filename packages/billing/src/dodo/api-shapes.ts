/**
 * Request bodies and error reading shared by the Dodo provider (the app) and the setup CLI (plain node), so the
 * setup run's checkout check sends exactly what the app sends. No runtime imports: node runs this file as is.
 */

export interface CheckoutBodyInput {
  productId: string;
  customerEmail: string;
  returnUrl: string;
  trialDays: number;
  metadata: Record<string, string>;
}

/** POST /checkouts body for one subscription product. */
export function checkoutBody(input: CheckoutBodyInput) {
  return {
    product_cart: [{ product_id: input.productId, quantity: 1 }],
    customer: { email: input.customerEmail },
    return_url: input.returnUrl,
    // Explicit, so a product edited in the dashboard cannot hand out a trial twice or drop it. Dodo takes the
    // card at checkout either way and charges it when the trial ends.
    subscription_data: { trial_period_days: input.trialDays },
    // Echoed back on subscription webhooks so the subscription can be tied to the workspace.
    metadata: input.metadata,
  };
}

/**
 * Dodo's reason for refusing a request, for logs: its error code and message on one line, at most 300
 * characters. Dodo error bodies hold no secrets (never the key or card data); anything that is not JSON is
 * left out rather than echoed.
 */
export async function dodoErrorReason(res: Response): Promise<string> {
  let body: unknown;
  try {
    body = JSON.parse(await res.text());
  } catch {
    return "no reason given";
  }
  if (typeof body !== "object" || body === null) return "no reason given";
  const b = body as Record<string, unknown>;
  const parts = [b.code, b.error_code, b.message, b.error].filter((v): v is string => typeof v === "string" && v.length > 0);
  if (parts.length === 0) return "no reason given";
  return [...new Set(parts)].join(": ").replace(/\s+/g, " ").slice(0, 300);
}
