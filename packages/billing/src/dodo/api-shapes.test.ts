import { describe, expect, it } from "vitest";
import { checkoutBody, dodoErrorReason } from "./api-shapes";

describe("dodoErrorReason", () => {
  const res = (body: string) => new Response(body, { status: 400 });

  it("reads Dodo's code and message onto one line", async () => {
    expect(await dodoErrorReason(res(JSON.stringify({ code: "BUSINESS_NOT_VERIFIED", message: "Complete verification\nto go live" })))).toBe(
      "BUSINESS_NOT_VERIFIED: Complete verification to go live",
    );
    expect(await dodoErrorReason(res(JSON.stringify({ message: "Product   not\nfound" })))).toBe("Product not found");
    expect(await dodoErrorReason(res(JSON.stringify({ code: "X", message: "X" })))).toBe("X");
  });

  it("never echoes a body that is not Dodo's JSON error, and caps the length", async () => {
    expect(await dodoErrorReason(res("<html>gateway</html>"))).toBe("no reason given");
    expect(await dodoErrorReason(res(JSON.stringify({ detail: 1 })))).toBe("no reason given");
    expect(await dodoErrorReason(res("null"))).toBe("no reason given");
    expect((await dodoErrorReason(res(JSON.stringify({ message: "a".repeat(1000) })))).length).toBe(300);
  });
});

describe("checkoutBody", () => {
  it("is one product with the customer's email, the trial and the metadata", () => {
    expect(checkoutBody({ productId: "pdt_1", customerEmail: "a@b.co", returnUrl: "https://x/billing", trialDays: 14, metadata: { workspace_id: "w1" } })).toEqual({
      product_cart: [{ product_id: "pdt_1", quantity: 1 }],
      customer: { email: "a@b.co" },
      return_url: "https://x/billing",
      subscription_data: { trial_period_days: 14 },
      metadata: { workspace_id: "w1" },
    });
  });

  it("charges in the currency LogBeam chose, from the buyer's country, with Dodo's own currency switch off", () => {
    const base = { productId: "pdt_1", customerEmail: "a@b.co", returnUrl: "https://x/billing", trialDays: 0, metadata: {} };
    expect(checkoutBody({ ...base, currency: "inr", country: "in" })).toMatchObject({
      billing_address: { country: "IN" },
      billing_currency: "INR",
      feature_flags: { allow_currency_selection: false },
    });
  });

  it("leaves out a country Cloudflare could not place, and the currency when none was chosen", () => {
    const base = { productId: "pdt_1", customerEmail: "a@b.co", returnUrl: "https://x/billing", trialDays: 0, metadata: {} };
    for (const country of ["XX", "T1", "", null, undefined]) {
      const body = checkoutBody({ ...base, country, currency: null });
      expect(body).not.toHaveProperty("billing_address");
      expect(body).not.toHaveProperty("billing_currency");
      expect(body).not.toHaveProperty("feature_flags");
    }
  });
});
