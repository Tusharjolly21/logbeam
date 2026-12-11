import { parseProps } from "../stats/props";

export interface PaymentProps {
  amountCents: number;
  currency: string;
  orderId: string;
  /** Who paid, as the payment provider knows them; null when it sent neither name nor email. */
  payer: Payer | null;
}

/** The name and email typed at checkout, from the provider's webhook (props payer_name, payer_email). "" when missing. */
export interface Payer {
  name: string;
  email: string;
}

/** A payer from its two stored texts, or null when both are empty. */
export function payerOf(name: unknown, email: unknown): Payer | null {
  const n = typeof name === "string" ? name.trim() : "";
  const e = typeof email === "string" ? email.trim() : "";
  return n || e ? { name: n, email: e } : null;
}

/** Reads the revenue properties of a stored purchase or refund. Missing or invalid values read as 0 or "". */
export function paymentProps(propsText: string): PaymentProps {
  const p = parseProps(propsText);
  const amount = p.amount_cents;
  return {
    amountCents: typeof amount === "number" && Number.isFinite(amount) ? Math.trunc(amount) : 0,
    currency: typeof p.currency === "string" ? p.currency : "",
    orderId: typeof p.order_id === "string" ? p.order_id : "",
    payer: payerOf(p.payer_name, p.payer_email),
  };
}
