import { canPayIn, currencyChoices, currencyForCountry, isPriceCurrency, type PriceCurrency } from "@logbeam/billing/src/regional-prices";

/** The cookie that remembers the currency a visitor picked, so the Billing page and checkout use it too. */
export const CURRENCY_COOKIE = "lb_currency";

export interface PricingCurrency {
  /** The currency to show prices in: the visitor's pick if they may pay in it, else their own country's. */
  currency: PriceCurrency;
  /** Every currency they may pick, their own first. */
  choices: PriceCurrency[];
}

/**
 * The currency a visitor sees prices in, and the ones they may switch to. Only Polar products carry local prices,
 * so with any other provider (or none, on a self-hosted build) it is US dollars only. A visitor may pick any
 * currency not cheaper than their own country's (`canPayIn`): the country is Cloudflare's cf-ipcountry.
 */
export function pricingCurrency(country: string | null, provider: string | null, picked?: string | null): PricingCurrency {
  if (provider !== "polar") return { currency: "usd", choices: ["usd"] };
  const choices = currencyChoices(country);
  const chosen = picked && isPriceCurrency(picked) && canPayIn(country, picked) ? picked : null;
  return { currency: chosen ?? currencyForCountry(country), choices };
}

/**
 * The currency to send to checkout: the visitor's pick when they may pay in it, otherwise none, which lets Polar
 * use their own country's. Never a currency cheaper than theirs, whatever the form or cookie says.
 */
export function checkoutCurrency(country: string | null, provider: string | null, picked: string | null | undefined): PriceCurrency | null {
  if (provider !== "polar" || !picked || !isPriceCurrency(picked)) return null;
  return canPayIn(country, picked) ? picked : null;
}

/** The value of one cookie in a Cookie header. */
export function readCookie(header: string | null, name: string): string | null {
  for (const part of (header ?? "").split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return decodeURIComponent(v.join("="));
  }
  return null;
}
