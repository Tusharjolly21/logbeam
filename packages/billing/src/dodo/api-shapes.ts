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
  /**
   * The currency to charge in (lower-case ISO code), one LogBeam checked the buyer may pay in. Dodo then charges the
   * product's localized price in it. Left out: Dodo picks from the buyer's country, falling back to US dollars.
   */
  currency?: string | null;
  /** The buyer's country (ISO alpha-2), which also sets the tax Dodo works out. Left out when unknown. */
  country?: string | null;
}

/** A real two-letter country code: Cloudflare sends XX for unknown and T1 for Tor, which Dodo would refuse. */
const realCountry = (c: string | null | undefined): string | null => {
  const code = c?.trim().toUpperCase() ?? "";
  return /^[A-Z]{2}$/.test(code) && code !== "XX" ? code : null;
};

/** POST /checkouts body for one subscription product. */
export function checkoutBody(input: CheckoutBodyInput) {
  const country = realCountry(input.country);
  return {
    product_cart: [{ product_id: input.productId, quantity: 1 }],
    customer: { email: input.customerEmail },
    return_url: input.returnUrl,
    // Explicit, so a product edited in the dashboard cannot hand out a trial twice or drop it. Dodo takes the
    // card at checkout either way and charges it when the trial ends.
    subscription_data: { trial_period_days: input.trialDays },
    // Echoed back on subscription webhooks so the subscription can be tied to the workspace.
    metadata: input.metadata,
    ...(country ? { billing_address: { country } } : {}),
    ...(input.currency
      ? {
          billing_currency: input.currency.toUpperCase(),
          // LogBeam already let the buyer pick among the currencies they may pay in (never one priced below their
          // own country's), so Dodo's own currency switch, which knows no such rule, stays off.
          feature_flags: { allow_currency_selection: false },
        }
      : {}),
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
