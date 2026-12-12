"use client";

import type { ButtonHTMLAttributes } from "react";
import { trackOwnEvent, type OwnEvents } from "@/lib/analytics/track";

/** The Billing page's submit button. For a checkout it also records checkout_opened before the form goes out. */
export function PlanSubmitButton({ checkout, ...button }: ButtonHTMLAttributes<HTMLButtonElement> & { checkout?: OwnEvents["checkout_opened"] }) {
  return (
    <button
      type="submit"
      {...button}
      onClick={(e) => {
        if (checkout) trackOwnEvent("checkout_opened", checkout);
        button.onClick?.(e);
      }}
    />
  );
}
