import { DODO_CURRENCIES, POLAR_CURRENCIES } from "@logbeam/billing/src/regional-prices";

/**
 * Who sells LogBeam plans (the merchant of record), for every page that names them: pricing, about, contact, the
 * Terms, the Privacy Policy and the refund policy. Those pages are built ahead of time, so this is a constant rather
 * than read from the Worker's BILLING_PROVIDER: change SELLER below in the same pull request that moves sales to
 * another provider (the "Dodo setup" or "Polar setup" workflow sets BILLING_PROVIDER to match).
 */
export interface Merchant {
  /** Also the BrandMark id, so its real logo shows (never a letter tile). */
  id: "dodo" | "polar";
  name: string;
  /** The legal entity that sells to the buyer. */
  legalName: string;
  /** Where it is, for the Privacy Policy's list of service providers. */
  location: string;
  /** Where buyers can write about a charge, besides LogBeam's own support address. */
  supportEmail: string;
  /** How many currencies prices show and are charged in, US dollars included. */
  currencyCount: number;
  /** The payment methods a buyer can count on, in one sentence fragment ("card, Apple Pay ..."). */
  paymentMethods: string;
  /** The seller's dashboard for LogBeam's own account (payouts, refunds, invoices), linked from the admin area. */
  dashboardUrl: string;
}

export const MERCHANTS: Record<Merchant["id"], Merchant> = {
  dodo: {
    id: "dodo",
    name: "Dodo Payments",
    legalName: "Dodo Payments Inc.",
    location: "USA (Dodo Payments Inc.)",
    supportEmail: "support@dodopayments.com",
    currencyCount: DODO_CURRENCIES.size,
    paymentMethods: "card, Apple Pay, Google Pay or UPI in India",
    dashboardUrl: "https://app.dodopayments.com",
  },
  polar: {
    id: "polar",
    name: "Polar",
    legalName: "Polar Software, Inc.",
    location: "USA (Polar Software, Inc.; card payments through Stripe)",
    supportEmail: "support@polar.sh",
    currencyCount: POLAR_CURRENCIES.size,
    paymentMethods: "card, Apple Pay, Google Pay, UPI in India or Kakao Pay and Naver Pay in Korea",
    dashboardUrl: "https://polar.sh/dashboard/logbeam",
  },
};

/** Sells LogBeam plans since Dec 14, 2026 (Polar sold them from Dec 12). */
export const SELLER: Merchant = MERCHANTS.dodo;
