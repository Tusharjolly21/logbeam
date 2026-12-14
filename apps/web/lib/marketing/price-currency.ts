import { canPayIn, currencyChoices, currencyForCountry, DODO_CURRENCIES, isPriceCurrency, POLAR_CURRENCIES, type ChargeCurrencies, type PriceCurrency } from "@logbeam/billing/src/regional-prices";

/** The cookie that remembers the currency a visitor picked, so the Billing page and checkout use it too. */
export const CURRENCY_COOKIE = "lb_currency";

export interface PricingCurrency {
  /** The currency to show prices in: the visitor's pick if they may pay in it, else their own country's. */
  currency: PriceCurrency;
  /** Every currency they may pick, their own first. */
  choices: PriceCurrency[];
}

/** The currencies each provider's products carry prices in. Any other provider (or none, self-hosted): dollars only. */
const CHARGES: Record<string, ChargeCurrencies> = { polar: POLAR_CURRENCIES, dodo: DODO_CURRENCIES };

/**
 * The currency a visitor sees prices in, and the ones they may switch to: those the selling provider charges in, and
 * of those any not cheaper than the visitor's own country's (`canPayIn`). The country is Cloudflare's cf-ipcountry.
 */
export function pricingCurrency(country: string | null, provider: string | null, picked?: string | null): PricingCurrency {
  const charges = provider ? CHARGES[provider] : undefined;
  if (!charges) return { currency: "usd", choices: ["usd"] };
  const choices = currencyChoices(country, charges);
  const chosen = picked && isPriceCurrency(picked) && charges.has(picked) && canPayIn(country, picked) ? picked : null;
  return { currency: chosen ?? currencyForCountry(country, charges), choices };
}

/**
 * The currency to send to checkout: the visitor's pick when they may pay in it. Otherwise, for Polar none (Polar uses
 * their country's), and for Dodo their own country's currency, sent explicitly so Dodo charges the local price
 * LogBeam showed them. Never a currency cheaper than theirs, whatever the form or cookie says.
 */
export function checkoutCurrency(country: string | null, provider: string | null, picked: string | null | undefined): PriceCurrency | null {
  const charges = provider ? CHARGES[provider] : undefined;
  if (!charges) return null;
  if (picked && isPriceCurrency(picked) && charges.has(picked) && canPayIn(country, picked)) return picked;
  return provider === "dodo" ? currencyForCountry(country, charges) : null;
}

/** The value of one cookie in a Cookie header. */
export function readCookie(header: string | null, name: string): string | null {
  for (const part of (header ?? "").split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return decodeURIComponent(v.join("="));
  }
  return null;
}
