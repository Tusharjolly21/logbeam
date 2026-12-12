"use client";

import { formatLocalPrice, planPriceIn, useLocalCurrency } from "@/lib/marketing/local-currency";

/** "₹369": the cheapest plan's monthly price, in the same currency as the pricing card. */
export function FromPrice({ priceCents }: { priceCents: { month: number; year: number } }) {
  const { currency } = useLocalCurrency();
  return <>{formatLocalPrice(planPriceIn(priceCents, "month", currency).total, currency)}</>;
}
