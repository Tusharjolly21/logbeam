import { parseProps } from "../stats/props";

export interface PaymentProps {
  /** What the payment counts for: in the provider's base currency when it gave one (see `charged`), else as charged. */
  amountCents: number;
  currency: string;
  orderId: string;
  /** What the buyer was charged, when that was another currency than `currency`; null when they are the same. */
  charged: Money | null;
  /** Who paid, as the payment provider knows them; null when it sent neither name nor email. */
  payer: Payer | null;
}

export interface Money {
  amountCents: number;
  currency: string;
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

/**
 * True when the provider said what the payment is worth in the merchant's currency (base_amount_cents and
 * base_currency, from Dodo's settlement). Mirrors HAS_BASE in sql.ts.
 */
export function hasBase(p: Record<string, unknown>): boolean {
  return typeof p.base_amount_cents === "number" && Number.isFinite(p.base_amount_cents) && typeof p.base_currency === "string" && p.base_currency !== "";
}

/** Reads the revenue properties of a stored purchase or refund. Missing or invalid values read as 0 or "". */
export function paymentProps(propsText: string): PaymentProps {
  const p = parseProps(propsText);
  const amount = p.amount_cents;
  const charged: Money = {
    amountCents: typeof amount === "number" && Number.isFinite(amount) ? Math.trunc(amount) : 0,
    currency: typeof p.currency === "string" ? p.currency : "",
  };
  const base = hasBase(p) ? { amountCents: Math.trunc(p.base_amount_cents as number), currency: p.base_currency as string } : null;
  return {
    ...(base ?? charged),
    charged: base ? charged : null,
    orderId: typeof p.order_id === "string" ? p.order_id : "",
    payer: payerOf(p.payer_name, p.payer_email),
  };
}
