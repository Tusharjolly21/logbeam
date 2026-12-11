import { describe, expect, it } from "vitest";
import { paymentProps } from "./props";

describe("paymentProps", () => {
  it("counts a payment as charged when the provider gave no base amount", () => {
    expect(paymentProps(JSON.stringify({ amount_cents: 4900, currency: "USD", order_id: "o1" }))).toEqual({
      amountCents: 4900,
      currency: "USD",
      charged: null,
      orderId: "o1",
      payer: null,
    });
  });

  it("counts a payment in another currency as what the provider credits for it, keeping what was charged", () => {
    const p = paymentProps(JSON.stringify({ amount_cents: 349900, currency: "INR", order_id: "o2", base_amount_cents: 3788, base_currency: "USD", payer_name: " Gurjyot Singh ", payer_email: "g@example.com" }));
    expect(p).toEqual({ amountCents: 3788, currency: "USD", charged: { amountCents: 349900, currency: "INR" }, orderId: "o2", payer: { name: "Gurjyot Singh", email: "g@example.com" } });
  });

  it("ignores a base amount that is not a number or has no currency", () => {
    for (const bad of [{ base_amount_cents: "3788", base_currency: "USD" }, { base_amount_cents: 3788, base_currency: "" }, { base_amount_cents: 3788 }]) {
      expect(paymentProps(JSON.stringify({ amount_cents: 349900, currency: "INR", ...bad })).charged).toBeNull();
    }
  });
});
