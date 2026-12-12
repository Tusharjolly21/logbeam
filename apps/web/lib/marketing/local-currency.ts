"use client";

import { useSyncExternalStore } from "react";
import { formatLocalPrice, isPriceCurrency, localPrice, type PriceCurrency } from "@logbeam/billing/src/regional-prices";
import type { BillingInterval } from "@logbeam/billing";
import { CURRENCY_COOKIE } from "./price-currency";

/**
 * The currency the pricing card shows, shared by every price on the page. It starts in US dollars (what the static
 * page was rendered in), then switches to the visitor's own (or the one they picked before) once
 * /api/pricing/currency answers. Picking another one remembers it in a cookie, which the Billing page and checkout
 * read too.
 */
type State = { currency: PriceCurrency; choices: PriceCurrency[] };
const START: State = { currency: "usd", choices: ["usd"] };
let state: State = START;
let asked = false;
const listeners = new Set<() => void>();

function set(next: State) {
  state = next;
  for (const l of listeners) l();
}

function ask() {
  if (asked || typeof fetch === "undefined") return;
  asked = true;
  fetch("/api/pricing/currency")
    .then((r) => (r.ok ? r.json() : null))
    .then((body: unknown) => {
      if (typeof body !== "object" || body === null) return;
      const b = body as { currency?: unknown; choices?: unknown };
      const choices = Array.isArray(b.choices) ? b.choices.filter((c): c is PriceCurrency => typeof c === "string" && isPriceCurrency(c)) : [];
      if (typeof b.currency === "string" && isPriceCurrency(b.currency) && choices.length > 0) set({ currency: b.currency, choices });
    })
    .catch(() => {});
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  ask();
  return () => listeners.delete(listener);
}

/** Remembers a picked currency for a year, for this site only. */
export function rememberCurrency(currency: PriceCurrency) {
  document.cookie = `${CURRENCY_COOKIE}=${currency}; path=/; max-age=31536000; samesite=lax; secure`;
}

/** The currency in use, the ones the visitor may pick, and a way to pick one. */
export function useLocalCurrency() {
  const s = useSyncExternalStore(subscribe, () => state, () => START);
  return {
    currency: s.currency,
    choices: s.choices,
    pick: (currency: PriceCurrency) => {
      if (!s.choices.includes(currency)) return;
      rememberCurrency(currency);
      set({ ...state, currency });
    },
  };
}

/** A plan's price in `currency`: what is charged each interval, and that spread over its months (minor units). */
export function planPriceIn(priceCents: Record<BillingInterval, number>, interval: BillingInterval, currency: PriceCurrency) {
  const total = localPrice(priceCents, interval, currency);
  return { total, perMonth: interval === "year" ? Math.round(total / 12) : total };
}

export { formatLocalPrice };
