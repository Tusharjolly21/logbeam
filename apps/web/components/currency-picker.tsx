"use client";

import { useMemo } from "react";
import type { PriceCurrency } from "@logbeam/billing/src/regional-prices";
import { ChevronDownIcon } from "./icons";
import { Select } from "./select";

/** "Indian rupee" for "inr"; the code where the browser has no name for it. */
export function currencyName(currency: string): string {
  try {
    const name = new Intl.DisplayNames(["en"], { type: "currency" }).of(currency.toUpperCase());
    return name && name.toUpperCase() !== currency.toUpperCase() ? name : currency.toUpperCase();
  } catch {
    return currency.toUpperCase();
  }
}

/**
 * The small "INR ▾" in "Prices in INR": a searchable list of the currencies the visitor may pay in, their own first,
 * then US dollars, then the rest. Picking one shows every price in it and makes checkout charge in it.
 */
export function CurrencyPicker({ value, choices, onChange }: { value: PriceCurrency; choices: readonly PriceCurrency[]; onChange: (c: PriceCurrency) => void }) {
  const options = useMemo(
    () => choices.map((c, i) => ({ value: c, label: c.toUpperCase(), hint: currencyName(c), dividerBefore: i === 2 && choices[0] !== "usd" ? true : i === 1 && choices[0] === "usd" })),
    [choices],
  );
  return (
    <Select
      options={options}
      value={value}
      onChange={(v) => onChange(v as PriceCurrency)}
      aria-label="Currency to pay in"
      title="Currency to pay in"
      searchPlaceholder="Search currencies"
      listMinWidth={220}
      className="inline-flex items-center gap-0.5 rounded-md px-1 font-medium text-ink underline decoration-line underline-offset-2 hover:decoration-ink"
      trigger={
        <>
          {value.toUpperCase()}
          <ChevronDownIcon width={12} height={12} aria-hidden />
        </>
      }
    />
  );
}
