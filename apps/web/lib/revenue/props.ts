import { parseProps } from "../stats/props";

export interface PaymentProps {
  amountCents: number;
  currency: string;
  orderId: string;
}

/** Reads the revenue properties of a stored purchase or refund. Missing or invalid values read as 0 or "". */
export function paymentProps(propsText: string): PaymentProps {
  const p = parseProps(propsText);
  const amount = p.amount_cents;
  return {
    amountCents: typeof amount === "number" && Number.isFinite(amount) ? Math.trunc(amount) : 0,
    currency: typeof p.currency === "string" ? p.currency : "",
    orderId: typeof p.order_id === "string" ? p.order_id : "",
  };
}
