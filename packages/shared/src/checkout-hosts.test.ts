import { describe, expect, it } from "vitest";
import { CHECKOUT_DOMAINS, CHECKOUT_HOSTS, isCheckoutHost } from "./checkout-hosts";
import { canonicalReferrerHost } from "./referrers";

describe("isCheckoutHost", () => {
  it.each([
    "checkout.dodopayments.com",
    "test.checkout.dodopayments.com",
    "checkout.stripe.com",
    "buy.stripe.com",
    "billing.stripe.com",
    "hooks.stripe.com",
    "buy.polar.sh",
    "polar.sh",
    "sandbox.polar.sh",
    "mystore.lemonsqueezy.com",
    "checkout.paddle.com",
    "sandbox-buy.paddle.com",
    "pay.paddle.io",
    "paypal.com",
    "sandbox.paypal.com",
    "api.razorpay.com",
    "rzp.io",
    "gumroad.com",
    "checkout.shopify.com",
    "shop.app",
  ])("%s is a checkout", (host) => expect(isCheckoutHost(host)).toBe(true));

  it("matches hosts as browsers send them, before they are cleaned", () => {
    expect(isCheckoutHost("www.paypal.com")).toBe(true);
    expect(isCheckoutHost("Checkout.Stripe.com.")).toBe(true);
  });

  it.each([
    "",
    "google.com",
    "stripe.com",
    "dashboard.stripe.com",
    "dodopayments.com",
    "someone.gumroad.com",
    "notpaypal.com",
    "paypal.com.evil.example",
    "checkout.example.com",
  ])("%s is not a checkout", (host) => expect(isCheckoutHost(host)).toBe(false));

  it("lists only canonical, plain hosts, so stored referrers match them", () => {
    for (const h of [...CHECKOUT_DOMAINS, ...CHECKOUT_HOSTS]) {
      expect(h).toMatch(/^[a-z0-9.-]+$/);
      expect(canonicalReferrerHost(h), h).toBe(h);
    }
  });
});
