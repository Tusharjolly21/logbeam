import { providerFromEnv } from "@/lib/billing-core";
import { CURRENCY_COOKIE, pricingCurrency, readCookie } from "@/lib/marketing/price-currency";

export const dynamic = "force-dynamic";

/**
 * The currency to show prices in for this visitor, and the ones they may pick, for the (static) pricing card:
 * `{ "currency": "inr", "choices": ["inr", "usd", ...] }`. Uses only the country Cloudflare reports and the
 * visitor's own currency cookie; nothing is stored.
 */
export function GET(request: Request): Response {
  const h = request.headers;
  const body = pricingCurrency(h.get("cf-ipcountry"), providerFromEnv(process.env)?.name ?? null, readCookie(h.get("cookie"), CURRENCY_COOKIE));
  return Response.json(body, { headers: { "cache-control": "private, no-store" } });
}
