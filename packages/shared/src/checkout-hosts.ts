/**
 * Payment pages a buyer is sent to and then back from. After paying, the checkout redirects the
 * buyer to the site, and the browser reports the checkout as the referrer of that page view
 * ("checkout.dodopayments.com"). That is not where the buyer came from: the site sent them
 * there. Reports treat such a page view like a link inside the site, so the checkout never shows
 * up as a source and never takes credit from the one that brought the buyer.
 *
 * Every rule is data. Hosts are canonical (canonicalReferrerHost): lower case, no "www.".
 */

/** A host here matches itself and all of its subdomains ("test.checkout.dodopayments.com"). */
export const CHECKOUT_DOMAINS: readonly string[] = [
  // Stripe: Checkout, Payment Links, customer portal, hosted invoices, 3-D Secure.
  "checkout.stripe.com",
  "buy.stripe.com",
  "billing.stripe.com",
  "invoice.stripe.com",
  "pay.stripe.com",
  "hooks.stripe.com",
  // Dodo Payments: checkout, test-mode checkout and the customer portal.
  "checkout.dodopayments.com",
  "customer.dodopayments.com",
  // Polar: checkout links.
  "buy.polar.sh",
  // Lemon Squeezy: every store's checkout lives on <store>.lemonsqueezy.com.
  "lemonsqueezy.com",
  // Paddle: classic and Billing checkouts, payment links.
  "checkout.paddle.com",
  "sandbox-checkout.paddle.com",
  "buy.paddle.com",
  "sandbox-buy.paddle.com",
  "paddle.io",
  // Creem.
  "creem.io",
  // FastSpring.
  "onfastspring.com",
  // PayPal and Braintree.
  "paypal.com",
  "braintreegateway.com",
  // Shopify checkout and Shop Pay.
  "checkout.shopify.com",
  "pay.shopify.com",
  "shop.app",
  // Razorpay, Cashfree, PhonePe, Paytm, Instamojo (India).
  "razorpay.com",
  "rzp.io",
  "cashfree.com",
  "phonepe.com",
  "paytm.in",
  "instamojo.com",
  // Paystack and Flutterwave (Africa).
  "checkout.paystack.com",
  "paystack.co",
  "checkout.flutterwave.com",
  // Mollie, Adyen, Klarna, 2Checkout.
  "mollie.com",
  "adyen.com",
  "klarna.com",
  "2checkout.com",
  // Wallets and pay-later.
  "pay.google.com",
  "payments.amazon.com",
  "pay.amazon.com",
  "afterpay.com",
  "clearpay.co.uk",
  "affirm.com",
  // Crypto checkout.
  "commerce.coinbase.com",
];

/**
 * A host here matches only itself: its subdomains are storefronts or creator pages, which are a
 * real source ("someone.gumroad.com" sent a visitor), while the bare host runs the checkout.
 */
export const CHECKOUT_HOSTS: readonly string[] = ["gumroad.com", "app.gumroad.com", "polar.sh", "sandbox.polar.sh", "payhip.com"];

/** Whether a canonical referrer host is a payment page the site sent the visitor to. */
export function isCheckoutHost(host: string): boolean {
  const h = host.trim().toLowerCase().replace(/\.$/, "").replace(/^www\./, "");
  if (!h) return false;
  if (CHECKOUT_HOSTS.includes(h)) return true;
  return CHECKOUT_DOMAINS.some((d) => h === d || h.endsWith(`.${d}`));
}
