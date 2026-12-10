import { describe, expect, it } from "vitest";
import { returnedFromCheckout, SOURCE_SQL, sourceOf } from "./source";

describe("sourceOf", () => {
  it("keeps a referrer from another site", () => {
    expect(sourceOf("google.com", "example.com")).toBe("google.com");
    expect(sourceOf("stripe.com", "example.com")).toBe("stripe.com");
  });

  it("counts a link from the site itself as direct", () => {
    expect(sourceOf("example.com", "example.com")).toBe("");
  });

  it("never names a payment checkout as the source: the site sent the buyer there", () => {
    expect(sourceOf("checkout.dodopayments.com", "example.com")).toBe("");
    expect(sourceOf("checkout.stripe.com", "example.com")).toBe("");
    expect(sourceOf("buy.polar.sh", "example.com")).toBe("");
    expect(sourceOf("shop.lemonsqueezy.com", "example.com")).toBe("");
  });

  it("keeps direct as direct", () => expect(sourceOf("", "example.com")).toBe(""));
});

describe("returnedFromCheckout", () => {
  it("tells a return from a checkout apart from any other arrival", () => {
    expect(returnedFromCheckout("checkout.dodopayments.com")).toBe(true);
    expect(returnedFromCheckout("google.com")).toBe(false);
    expect(returnedFromCheckout("")).toBe(false);
  });
});

describe("SOURCE_SQL", () => {
  it("folds self-referrals and checkouts into direct, by host and by subdomain", () => {
    expect(SOURCE_SQL.startsWith("if(referrer = host OR ")).toBe(true);
    expect(SOURCE_SQL).toContain("'checkout.dodopayments.com'");
    expect(SOURCE_SQL).toContain("'gumroad.com'");
    expect(SOURCE_SQL).toContain("endsWith(");
    expect(SOURCE_SQL.endsWith(", '', referrer)")).toBe(true);
  });

  it("holds no query parameters or quotes beyond the host literals", () => {
    expect(SOURCE_SQL).not.toMatch(/[{};]/);
    expect(SOURCE_SQL.match(/'/g)!.length % 2).toBe(0);
  });
});
