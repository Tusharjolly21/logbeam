/**
 * Request bodies and error reading shared by the Polar provider (the app) and the setup CLI (plain node), so the
 * setup run's checkout check sends exactly what the app sends. No runtime imports: node runs this file as is.
 */

export const POLAR_API_URL = { sandbox: "https://sandbox-api.polar.sh", production: "https://api.polar.sh" } as const;
export type PolarMode = keyof typeof POLAR_API_URL;

export interface CheckoutBodyInput {
  productId: string;
  customerEmail: string;
  successUrl: string;
  trialDays: number;
  metadata: Record<string, string>;
}

/**
 * The free trial part of a checkout. Always explicit, so a product edited in the dashboard can neither hand out a
 * second trial nor drop the first. Polar takes the card at checkout either way and charges it when the trial ends.
 */
export function trialFields(trialDays: number) {
  return trialDays > 0 ? { allow_trial: true, trial_interval: "day", trial_interval_count: trialDays } : { allow_trial: false };
}

/** POST /v1/checkouts/ body for one subscription product. */
export function checkoutBody(input: CheckoutBodyInput) {
  return {
    products: [input.productId],
    customer_email: input.customerEmail,
    success_url: input.successUrl,
    ...trialFields(input.trialDays),
    // Polar copies checkout metadata onto the subscription, so its webhooks can be tied to the workspace.
    metadata: input.metadata,
  };
}

/**
 * Polar's reason for refusing a request, for logs: its error name and detail on one line, at most 300 characters.
 * Validation errors list each field's message. Polar error bodies hold no secrets (never the token or card data);
 * anything that is not JSON is left out rather than echoed.
 */
export async function polarErrorReason(res: Response): Promise<string> {
  let body: unknown;
  try {
    body = JSON.parse(await res.text());
  } catch {
    return "no reason given";
  }
  if (typeof body !== "object" || body === null) return "no reason given";
  const b = body as Record<string, unknown>;
  const detail = Array.isArray(b.detail)
    ? b.detail
        .map((d) => {
          if (typeof d !== "object" || d === null) return null;
          const e = d as Record<string, unknown>;
          const loc = Array.isArray(e.loc) ? e.loc.filter((x) => typeof x === "string" || typeof x === "number").join(".") : "";
          return typeof e.msg === "string" ? (loc ? `${loc}: ${e.msg}` : e.msg) : null;
        })
        .filter((s): s is string => !!s)
        .join("; ")
    : b.detail;
  const parts = [b.error, detail].filter((v): v is string => typeof v === "string" && v.length > 0);
  if (parts.length === 0) return "no reason given";
  return [...new Set(parts)].join(": ").replace(/\s+/g, " ").slice(0, 300);
}
