"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import type { PriceCurrency } from "@logbeam/billing/src/regional-prices";
import { CurrencyPicker } from "@/components/currency-picker";
import { rememberCurrency } from "@/lib/marketing/local-currency";

/** "Prices in INR ▾" above the plans: picking a currency remembers it and redraws the prices (and checkout) in it. */
export function CurrencySwitch({ value, choices }: { value: PriceCurrency; choices: readonly PriceCurrency[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <p className={`inline-flex items-center gap-1 text-sm text-muted transition-opacity ${pending ? "opacity-60" : ""}`}>
      Prices in
      <CurrencyPicker
        value={value}
        choices={choices}
        onChange={(c) => {
          rememberCurrency(c);
          start(() => router.refresh());
        }}
      />
    </p>
  );
}
